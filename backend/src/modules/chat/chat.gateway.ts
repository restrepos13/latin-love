import { Server as SocketIOServer, Socket } from "socket.io";
import { prisma } from "../../lib/prisma";
import { userRoom } from "../../realtime/socket";
import { detectViolation } from "../../lib/contentFilter";
import { scheduleNpcReplyIfApplicable } from "../npc/npc.service";
import { createNotification } from "../notifications/notifications.service";
import { toPublicPhotoUrl } from "../profile/storage";

type SendAck = (response: { ok: true } | { ok: false; reason: string }) => void;

async function findParticipantMatch(matchId: string, userId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match || match.unmatchedAt) return null;
  if (match.userAId !== userId && match.userBId !== userId) return null;
  return match;
}

function otherParticipant(match: { userAId: string; userBId: string }, userId: string): string {
  return match.userAId === userId ? match.userBId : match.userAId;
}

// Un match nace PENDING cuando viene de un mensaje previo al match (POST
// /likes/message-request — el remitente ya le había dado like al destinatario). Responder
// a ese mensaje cuenta como que el destinatario también da like: si con eso el like queda
// mutuo en ambas direcciones, el match pasa a ACTIVE y se dispara el mismo evento match:new
// (mismo payload que arma swipes.router.ts) para que aparezca el modal "¡Es un match!".
//
// Se llama como `void ...(...)` desde message:send — nunca debe lanzar sin capturar: sin un
// try/catch acá, un error transitorio (un blip de la base de datos) se vuelve una promesa
// rechazada sin manejar, y Node mata todo el proceso del backend por eso desde la v15 — no
// solo esta petición, todo el mundo conectado en ese momento.
async function activatePendingMatchIfMutual(
  io: SocketIOServer,
  match: { id: string; userAId: string; userBId: string },
  senderId: string
): Promise<void> {
  try {
    const recipientId = otherParticipant(match, senderId);

    await prisma.swipe.upsert({
      where: { fromUserId_toUserId: { fromUserId: senderId, toUserId: recipientId } },
      create: { fromUserId: senderId, toUserId: recipientId, action: "LIKE" },
      update: { action: "LIKE" },
    });

    const [forwardLike, reverseLike] = await Promise.all([
      prisma.swipe.findUnique({ where: { fromUserId_toUserId: { fromUserId: senderId, toUserId: recipientId } } }),
      prisma.swipe.findUnique({ where: { fromUserId_toUserId: { fromUserId: recipientId, toUserId: senderId } } }),
    ]);
    if (forwardLike?.action !== "LIKE" || reverseLike?.action !== "LIKE") return;

    // Puede que swipes.router.ts ya haya activado este mismo match por el otro lado (la
    // persona le dio like de vuelta desde "Te dieron like" casi al mismo tiempo que
    // respondía acá) — sin este chequeo, ambos caminos disparan match:new y la notificación
    // por separado y la persona ve el popup de "¡es un match!" duplicado. No es una carrera
    // rara: pasa siempre que dos personas interactúan con la misma conexión pendiente casi
    // al mismo tiempo, algo común, no un caso extremo.
    const current = await prisma.match.findUnique({ where: { id: match.id }, select: { status: true } });
    if (current?.status === "ACTIVE") return;

    const updated = await prisma.match.update({ where: { id: match.id }, data: { status: "ACTIVE" } });

    const [userA, userB] = await Promise.all([
      prisma.user.findUnique({
        where: { id: updated.userAId },
        include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } },
      }),
      prisma.user.findUnique({
        where: { id: updated.userBId },
        include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } },
      }),
    ]);

    async function matchPayloadFor(userId: string) {
      const other = updated.userAId === userId ? userB : userA;
      const rawPhotoUrl = other?.photos[0]?.url ?? null;
      return {
        id: updated.id,
        status: updated.status,
        otherUser: {
          id: other?.id,
          name: other?.profile?.name ?? null,
          photoUrl: rawPhotoUrl ? await toPublicPhotoUrl(rawPhotoUrl) : null,
        },
      };
    }

    io.to(userRoom(updated.userAId)).emit("match:new", { match: await matchPayloadFor(updated.userAId) });
    io.to(userRoom(updated.userBId)).emit("match:new", { match: await matchPayloadFor(updated.userBId) });

    for (const participantId of [updated.userAId, updated.userBId]) {
      const otherName = (await matchPayloadFor(participantId)).otherUser.name ?? "alguien";
      void createNotification({
        userId: participantId,
        type: "MATCH",
        title: "¡Nuevo match!",
        body: `Hiciste match con ${otherName}.`,
        linkPath: `/matches/${updated.id}`,
      });
    }
  } catch (err) {
    console.error("activatePendingMatchIfMutual failed", err);
  }
}

export function registerChatHandlers(io: SocketIOServer, socket: Socket) {
  const userId = socket.data.userId as string;

  if (socket.data.userRole !== "USER") return;

  socket.on(
    "message:send",
    async ({ matchId, body }: { matchId: string; body: string }, ack?: SendAck) => {
      const match = await findParticipantMatch(matchId, userId);
      if (!match || !body?.trim()) {
        ack?.({ ok: false, reason: "invalid" });
        return;
      }

      const violation = await detectViolation(body);
      if (violation) {
        ack?.({ ok: false, reason: violation });
        return;
      }

      const message = await prisma.message.create({
        data: { matchId: match.id, senderId: userId, body },
      });

      io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("message:new", message);
      ack?.({ ok: true });

      const recipientId = otherParticipant(match, userId);
      const senderProfile = await prisma.profile.findUnique({ where: { userId }, select: { name: true } });
      void createNotification({
        userId: recipientId,
        type: "MESSAGE",
        title: senderProfile?.name ?? "Nuevo mensaje",
        body,
        linkPath: `/matches/${match.id}`,
      });

      if (match.status === "PENDING") {
        void activatePendingMatchIfMutual(io, match, userId);
      }

      void scheduleNpcReplyIfApplicable(io, match, recipientId);
    }
  );

  socket.on("typing", async ({ matchId }: { matchId: string }) => {
    const match = await findParticipantMatch(matchId, userId);
    if (!match) return;

    io.to(userRoom(otherParticipant(match, userId))).emit("typing", { matchId, userId });
  });

  socket.on("read", async ({ matchId }: { matchId: string }) => {
    const match = await findParticipantMatch(matchId, userId);
    if (!match) return;

    await prisma.message.updateMany({
      where: { matchId: match.id, senderId: { not: userId }, readAt: null },
      data: { readAt: new Date() },
    });

    io.to(userRoom(otherParticipant(match, userId))).emit("read", { matchId, readerId: userId });
  });
}
