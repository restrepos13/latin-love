import { Server as HttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { env } from "../config/env";
import { verifyAccessToken } from "../lib/jwt";
import { registerChatHandlers } from "../modules/chat/chat.gateway";
import { registerPresenceHandlers } from "./presence";

let io: SocketIOServer | undefined;

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

export function initSocket(server: HttpServer): SocketIOServer {
  io = new SocketIOServer(server, {
    cors: { origin: env.FRONTEND_URL, credentials: true },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error("unauthorized"));

    try {
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.userId;
      socket.data.userRole = payload.role;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(userRoom(socket.data.userId as string));
    registerChatHandlers(io as SocketIOServer, socket);
    registerPresenceHandlers(io as SocketIOServer, socket);
  });

  return io;
}

export function getIO(): SocketIOServer {
  if (!io) throw new Error("Socket.io not initialized");
  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  getIO().to(userRoom(userId)).emit(event, payload);
}

// A diferencia de emitToUser, esto va a TODOS los sockets conectados — para
// eventos públicos como los likes de Comunidad, que cualquiera con la
// pantalla abierta debe ver actualizarse, no solo quien dio el like.
export function broadcast(event: string, payload: unknown): void {
  getIO().emit(event, payload);
}
