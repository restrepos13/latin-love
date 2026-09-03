import type { NotificationType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { emitToUser } from "../../realtime/socket";
import { isUserOnline } from "../../realtime/presence";
import { sendPushNotification } from "../../lib/push";

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath?: string;
  // false para eventos que ya tienen su propio aviso en tiempo real y su
  // propio indicador de "sin ver" (los mensajes de chat: MatchesPage.tsx
  // lleva su propio unreadCount por match vía el socket message:new) — antes
  // CADA mensaje generaba además una fila en Notificaciones y un toast
  // idéntico, duplicando la misma información. Con persist:false se sigue
  // mandando el push si la persona está desconectada (esa sí es la única
  // forma real de que se entere si no tiene la app abierta), pero no se
  // guarda en la lista ni se le suma al contador de la campanita.
  persist?: boolean;
}

// Punto único para crear una notificación: la guarda, la manda por socket en
// tiempo real (mismo helper emitToUser que ya usan swipes/likes/chat, no hace
// falta pasarle `io`), y solo intenta push si el usuario NO está con la app
// abierta ahora mismo — si ya le llegó por socket, un push sería redundante.
//
// Nunca lanza — es un efecto secundario de cosas como un swipe o un mensaje;
// que falle no debe poder tumbar la acción real que la disparó. Por eso cada
// punto de disparo la llama con `void createNotification(...)` sin más.
export async function createNotification(input: CreateNotificationInput): Promise<void> {
  try {
    if (input.persist !== false) {
      const notification = await prisma.notification.create({
        data: {
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body,
          linkPath: input.linkPath,
        },
      });
      emitToUser(input.userId, "notification:new", notification);
    }

    if (isUserOnline(input.userId)) return;

    const subscriptions = await prisma.pushSubscription.findMany({ where: { userId: input.userId } });
    await Promise.all(
      subscriptions.map((subscription) =>
        sendPushNotification(subscription, {
          title: input.title,
          body: input.body,
          url: input.linkPath,
        })
      )
    );
  } catch (err) {
    console.error("createNotification failed", err);
  }
}
