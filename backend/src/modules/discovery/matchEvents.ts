import { prisma } from "../../lib/prisma";
import { emitToUser } from "../../realtime/socket";
import { createNotification } from "../notifications/notifications.service";
import { toPublicPhotoUrl } from "../profile/storage";

// Extraído de swipes.router.ts y chat.gateway.ts — ambos armaban el mismo
// payload de match y disparaban el mismo emit+notificación por separado
// (con pequeñas variaciones que ya habían empezado a divergir). Un tercer
// llamador (npcSwipeScheduler.ts) hacía inevitable la duplicación una vez
// más si esto no se compartía.
export interface MatchLike {
  id: string;
  status: string;
  userAId: string;
  userBId: string;
}

export async function buildMatchPayload(match: MatchLike, forUserId: string) {
  const otherId = match.userAId === forUserId ? match.userBId : match.userAId;
  const other = await prisma.user.findUnique({
    where: { id: otherId },
    include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } },
  });
  const rawPhotoUrl = other?.photos[0]?.url ?? null;
  return {
    id: match.id,
    status: match.status,
    otherUser: {
      id: other?.id,
      name: other?.profile?.name ?? null,
      photoUrl: rawPhotoUrl ? await toPublicPhotoUrl(rawPhotoUrl) : null,
    },
  };
}

// La decisión de "esto ya estaba ACTIVE, no dupliques el aviso" se queda en
// cada llamador (mismo patrón que ya existía) — acá solo se asume que sí
// corresponde avisar.
export async function notifyMatchActivated(match: MatchLike): Promise<void> {
  const [payloadForA, payloadForB] = await Promise.all([
    buildMatchPayload(match, match.userAId),
    buildMatchPayload(match, match.userBId),
  ]);

  emitToUser(match.userAId, "match:new", { match: payloadForA });
  emitToUser(match.userBId, "match:new", { match: payloadForB });

  void createNotification({
    userId: match.userAId,
    type: "MATCH",
    title: "¡Nuevo match!",
    body: `Hiciste match con ${payloadForA.otherUser.name ?? "alguien"}.`,
    linkPath: `/matches/${match.id}`,
  });
  void createNotification({
    userId: match.userBId,
    type: "MATCH",
    title: "¡Nuevo match!",
    body: `Hiciste match con ${payloadForB.otherUser.name ?? "alguien"}.`,
    linkPath: `/matches/${match.id}`,
  });
}
