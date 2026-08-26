import { Server as SocketIOServer, Socket } from "socket.io";
import { prisma } from "../lib/prisma";
import { userRoom } from "./socket";

// Cuenta de sockets abiertos por usuario, no un simple booleano — una persona puede tener el
// chat abierto en dos pestañas/dispositivos a la vez, y solo debe marcarse "desconectado"
// cuando cierra el último. En memoria del proceso: la infraestructura real hoy es una sola
// instancia EC2 con pm2, no varias instancias detrás de un balanceador, así que no hace
// falta Redis para esto.
const onlineCounts = new Map<string, number>();

export function isUserOnline(userId: string): boolean {
  return (onlineCounts.get(userId) ?? 0) > 0;
}

async function broadcastPresence(io: SocketIOServer, userId: string, isOnline: boolean) {
  const matches = await prisma.match.findMany({
    where: { OR: [{ userAId: userId }, { userBId: userId }], unmatchedAt: null },
    select: { userAId: true, userBId: true },
  });

  for (const match of matches) {
    const otherUserId = match.userAId === userId ? match.userBId : match.userAId;
    io.to(userRoom(otherUserId)).emit("presence:update", { userId, isOnline });
  }
}

export function registerPresenceHandlers(io: SocketIOServer, socket: Socket) {
  const userId = socket.data.userId as string;
  if (socket.data.userRole !== "USER") return;

  const previousCount = onlineCounts.get(userId) ?? 0;
  onlineCounts.set(userId, previousCount + 1);
  if (previousCount === 0) {
    void broadcastPresence(io, userId, true);
  }

  socket.on("disconnect", () => {
    const currentCount = onlineCounts.get(userId) ?? 1;
    const nextCount = currentCount - 1;
    if (nextCount <= 0) {
      onlineCounts.delete(userId);
      void broadcastPresence(io, userId, false);
    } else {
      onlineCounts.set(userId, nextCount);
    }
  });
}
