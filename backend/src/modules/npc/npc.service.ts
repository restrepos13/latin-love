import { Server as SocketIOServer } from "socket.io";
import type { Match } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { userRoom } from "../../realtime/socket";
import { generateNpcReply, type NpcReplyTurn } from "../../lib/npcReply";

const HISTORY_SIZE = 10;

function randomDelayMs(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min));
}

export async function scheduleNpcReplyIfApplicable(
  io: SocketIOServer,
  match: Match,
  otherUserId: string
): Promise<void> {
  const npcProfile = await prisma.npcProfile.findUnique({ where: { userId: otherUserId } });
  if (!npcProfile || !npcProfile.active) return;

  const recentMessages = await prisma.message.findMany({
    where: { matchId: match.id },
    orderBy: { createdAt: "desc" },
    take: HISTORY_SIZE,
  });

  const history: NpcReplyTurn[] = recentMessages
    .reverse()
    .map((message) => ({
      role: message.senderId === otherUserId ? "npc" : "user",
      content: message.body,
    }));

  const delayMs = randomDelayMs(npcProfile.replyDelayMinMs, npcProfile.replyDelayMaxMs);

  setTimeout(() => {
    void (async () => {
      io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("typing", {
        matchId: match.id,
        userId: otherUserId,
      });

      const replyBody = await generateNpcReply({
        systemPrompt: npcProfile.systemPrompt,
        history,
      });

      const message = await prisma.message.create({
        data: { matchId: match.id, senderId: otherUserId, body: replyBody },
      });

      io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("message:new", message);
    })();
  }, delayMs);
}
