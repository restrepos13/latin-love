import { Server as SocketIOServer, Socket } from "socket.io";
import { prisma } from "../../lib/prisma";
import { userRoom } from "../../realtime/socket";
import { detectViolation } from "../../lib/contentFilter";
import { scheduleNpcReplyIfApplicable } from "../npc/npc.service";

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

      void scheduleNpcReplyIfApplicable(io, match, otherParticipant(match, userId));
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
