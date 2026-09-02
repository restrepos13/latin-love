import type { Match, NpcHandoff, NpcProfile, NpcRelationship } from "@prisma/client";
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

// Forma del JSON armado arriba — Prisma tipa la columna `payload` como
// `Prisma.JsonValue` (básicamente `unknown`), así que esto es lo único que
// nos protege de un campo movido/renombrado por error entre las dos mitades
// de este archivo.
interface StoredHandoffPayload {
  npc?: { name?: string | null; archetype?: string | null } | null;
  realUser?: {
    id?: string | null;
    name?: string | null;
    city?: string | null;
    country?: string | null;
    primaryLanguage?: string | null;
  } | null;
  contactPhoneShared?: string | null;
  trust?: number;
  interest?: number;
  comfort?: number;
  summary?: string | null;
  keyFacts?: string[];
  promises?: string[];
}

// Contrato externo v1 — lo que de verdad recibe Sara, ya sea por el webhook
// (npcHandoffScheduler.ts) o por el endpoint de consulta
// (modules/integrations/sara.router.ts). Las dos vías usan esta MISMA
// función a propósito: si se armaran por separado, un día se desincronizan
// sin que nada lo note hasta que Sara reciba dos formas distintas del mismo
// evento según cómo lo haya obtenido.
//
// Nunca cambiar la forma de un campo ya publicado acá — un cambio
// incompatible es "version: 2", no una edición silenciosa de v1.
export interface ConversationHandoffV1 {
  event_type: "conversation.handoff.created";
  version: 1;
  handoff_id: string;
  created_at: string;
  npc: { external_id: string; name: string | null; archetype: string | null };
  user: {
    external_id: string;
    name: string | null;
    city: string | null;
    country: string | null;
    primary_language: string | null;
  };
  context: {
    trust: number;
    interest: number;
    comfort: number;
    summary: string | null;
    key_facts: string[];
    promises: string[];
    contact_phone_shared: string | null;
  };
}

export function buildHandoffContract(
  handoff: Pick<NpcHandoff, "externalId" | "npcUserId" | "realUserId" | "createdAt"> & { payload: unknown }
): ConversationHandoffV1 {
  // safeParse-por-campo no aplica acá (esto no viene de afuera, lo escribimos
  // nosotros mismos arriba) — el chequeo real es defensivo: un valor JSON
  // corrupto o de una forma vieja nunca debe tirar un 500 acá, solo entregar
  // huecos en vez del dato real.
  const payload = (handoff.payload ?? {}) as StoredHandoffPayload;

  return {
    event_type: "conversation.handoff.created",
    version: 1,
    // externalId (UUIDv4), NUNCA la PK interna `id` (cuid) — un cuid trae
    // timestamp/contador/huella de proceso codificados adentro, así que
    // conocer uno real filtra pistas sobre los IDs de filas vecinas. Ver el
    // comentario del campo en schema.prisma.
    handoff_id: handoff.externalId,
    created_at: handoff.createdAt.toISOString(),
    npc: {
      external_id: handoff.npcUserId,
      name: payload.npc?.name ?? null,
      archetype: payload.npc?.archetype ?? null,
    },
    user: {
      external_id: handoff.realUserId,
      name: payload.realUser?.name ?? null,
      city: payload.realUser?.city ?? null,
      country: payload.realUser?.country ?? null,
      primary_language: payload.realUser?.primaryLanguage ?? null,
    },
    context: {
      trust: payload.trust ?? 0,
      interest: payload.interest ?? 0,
      comfort: payload.comfort ?? 0,
      summary: payload.summary ?? null,
      key_facts: Array.isArray(payload.keyFacts) ? payload.keyFacts : [],
      promises: Array.isArray(payload.promises) ? payload.promises : [],
      contact_phone_shared: payload.contactPhoneShared ?? null,
    },
  };
}
