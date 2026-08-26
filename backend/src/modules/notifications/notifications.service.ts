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
