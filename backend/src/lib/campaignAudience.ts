import type { Gender, Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export interface AudienceFilter {
  genders?: Gender[];
  minMatches?: number;
  maxMatches?: number;
  // "ha hablado / está hablando con este personaje" — no basta con tener el
  // match, exige al menos un mensaje real en esa conversación.
  npcUserId?: string;
}

// Un Match no distingue quién es "userA"/"userB" por rol, así que contar
// matches por persona exige mirar las dos columnas — de ahí el UNION ALL en
// vez de un simple groupBy de Prisma sobre una sola columna. Se parte de
// "User" con LEFT JOIN (no de un GROUP BY solo sobre Match) a propósito: una
// persona con cero matches no aparece nunca en Match, y sin este LEFT JOIN
// quedaría excluida incluso pidiendo minMatches=0 o un maxMatches alto —
// se detectó al probar esta función contra datos reales antes de desplegar.
async function userIdsByMatchCount(min?: number, max?: number): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ user_id: string }[]>`
    SELECT u.id AS user_id
    FROM "User" u
    LEFT JOIN (
      SELECT user_id, COUNT(*) AS match_count FROM (
        SELECT "userAId" AS user_id FROM "Match"
        UNION ALL
        SELECT "userBId" AS user_id FROM "Match"
      ) combined
      GROUP BY user_id
    ) mc ON mc.user_id = u.id
    WHERE COALESCE(mc.match_count, 0) >= ${min ?? 0} AND COALESCE(mc.match_count, 0) <= ${max ?? 2147483647}
  `;
  return rows.map((r) => r.user_id);
}

async function userIdsTalkingWithNpc(npcUserId: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ user_id: string }[]>`
    SELECT DISTINCT CASE WHEN m."userAId" = ${npcUserId} THEN m."userBId" ELSE m."userAId" END AS user_id
    FROM "Match" m
    WHERE (m."userAId" = ${npcUserId} OR m."userBId" = ${npcUserId})
      AND EXISTS (SELECT 1 FROM "Message" msg WHERE msg."matchId" = m.id)
  `;
  return rows.map((r) => r.user_id);
}

function intersectAll(lists: string[][]): string[] {
  if (!lists.length) return [];
  let result = new Set(lists[0]);
  for (const list of lists.slice(1)) {
    const other = new Set(list);
    result = new Set([...result].filter((id) => other.has(id)));
  }
  return [...result];
}

// Fuente única de verdad para "quién recibe esta campaña" — usada tanto para
// el contador en vivo del formulario (audienceCountRequestSchema) como para
// el envío real en /:id/start, así el número que ve el admin antes de crear
// la campaña es exactamente a quién le va a llegar.
export async function resolveAudienceUserIds(
  channel: "EMAIL" | "WHATSAPP",
  audience: AudienceFilter | null | undefined
): Promise<string[]> {
  const where: Prisma.UserWhereInput =
    channel === "EMAIL"
      ? { role: "USER", isNpc: false, suspendedAt: null, emailVerified: true, marketingOptOut: false }
      : { role: "USER", isNpc: false, suspendedAt: null, marketingOptOut: false, phone: { not: null } };

  if (audience?.genders?.length) {
    where.profile = { gender: { in: audience.genders } };
  }

  const idFilters: string[][] = [];
  if (audience?.minMatches !== undefined || audience?.maxMatches !== undefined) {
    idFilters.push(await userIdsByMatchCount(audience.minMatches, audience.maxMatches));
  }
  if (audience?.npcUserId) {
    idFilters.push(await userIdsTalkingWithNpc(audience.npcUserId));
  }
  if (idFilters.length) {
    where.id = { in: intersectAll(idFilters) };
  }

  const users = await prisma.user.findMany({ where, select: { id: true } });
  return users.map((u) => u.id);
}

export async function countAudience(channel: "EMAIL" | "WHATSAPP", audience: AudienceFilter | null | undefined): Promise<number> {
  return (await resolveAudienceUserIds(channel, audience)).length;
}
