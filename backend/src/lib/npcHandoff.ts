import type { Match, NpcProfile, NpcRelationship } from "@prisma/client";
import { prisma } from "./prisma";
import { forceSummarizeRelationship } from "./npcRelationship";
import { reportError } from "./reportError";

/**
 * Traspaso de la conversación a otro sistema, en el momento exacto en que el
 * personaje comparte su número — sea porque lo ofreció por confianza o porque
 * se lo pidieron, acá ya no importa cuál: el código que llama a esto ya
 * comprobó que el número salió de verdad en un mensaje real (ver
 * npc.service.ts). Un registro por relación, para siempre — @unique en
 * relationshipId es lo que evita traspasar la misma pareja dos veces.
 *
 * La entrega real (POST al endpoint externo) vive en npcHandoffScheduler.ts:
 * acá solo se arma el paquete y se encola. Nunca debe romper la entrega del
 * mensaje al usuario, que para cuando esto se llama ya salió.
 */
export async function enqueueHandoffIfNeeded(
  relationship: Pick<NpcRelationship, "id" | "npcUserId" | "realUserId">,
  npcProfile: Pick<NpcProfile, "contactPhone" | "archetype">,
  match: Pick<Match, "id">
): Promise<void> {
  try {
    const existing = await prisma.npcHandoff.findUnique({ where: { relationshipId: relationship.id } });
    if (existing) return;

    // El resumen periódico solo se refresca cada REFRESH_EVERY mensajes — el
    // momento de compartir el número es justo el que más necesita estar al
    // día, no uno desactualizado hasta por REFRESH_EVERY-1 mensajes.
    await forceSummarizeRelationship(relationship.npcUserId, relationship.realUserId, match.id);

    const [fresh, npcProfileRow, realProfile] = await Promise.all([
      prisma.npcRelationship.findUniqueOrThrow({ where: { id: relationship.id } }),
      prisma.profile.findUnique({ where: { userId: relationship.npcUserId }, select: { name: true } }),
      prisma.profile.findUnique({
        where: { userId: relationship.realUserId },
        select: { name: true, city: true, country: true, primaryLanguage: true },
      }),
    ]);

    // Payload interno — no es el contrato del sistema externo (ese todavía no
    // existe). Cuando llegue el endpoint real, el adaptador que lo llame vive
    // en npcHandoffScheduler.ts, sin tocar cómo se arma esto.
    const payload = {
      npc: { name: npcProfileRow?.name ?? null, archetype: npcProfile.archetype ?? null },
      realUser: {
        id: relationship.realUserId,
        name: realProfile?.name ?? null,
        city: realProfile?.city ?? null,
        country: realProfile?.country ?? null,
        primaryLanguage: realProfile?.primaryLanguage ?? null,
      },
      contactPhoneShared: npcProfile.contactPhone,
      trust: fresh.trust,
      interest: fresh.interest,
      comfort: fresh.comfort,
      summary: fresh.summary,
      keyFacts: fresh.keyFacts,
      promises: fresh.promises,
      sharedAt: new Date().toISOString(),
    };

    await prisma.npcHandoff.create({
      data: {
        relationshipId: relationship.id,
        matchId: match.id,
        npcUserId: relationship.npcUserId,
        realUserId: relationship.realUserId,
        payload,
      },
    });
  } catch (err) {
    // Falla acá, nunca debe verse desde afuera: el mensaje que compartió el
    // número ya se le mandó al usuario antes de llegar a este punto.
    reportError(err, { source: "npcHandoff.enqueue", userId: relationship.realUserId });
  }
}
