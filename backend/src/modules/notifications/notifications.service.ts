import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { emitToUser } from "../../realtime/socket";
import { isUserOnline } from "../../realtime/presence";
import { sendPushNotification } from "../../lib/push";
import {
  renderNotificationTemplate,
  notificationBodyStorageKey,
  type NotificationBodyKey,
  type NotificationBodyVariant,
} from "../../lib/notificationTemplates";

// Exactamente una de las dos formas de contenido:
// - `literal`: texto real ya armado (MESSAGE/MESSAGE_REQUEST — el cuerpo de
//   un mensaje de verdad, o un nombre propio), que NUNCA debe traducirse —
//   se guarda y se manda tal cual, en el idioma en que ya vino.
// - `template`: se renderiza acá mismo en el idioma de quien RECIBE
//   (Profile.primaryLanguage, ver notificationTemplates.ts) para el
//   título/cuerpo real (usados en push y como respaldo), y además queda
//   guardado como bodyKey/bodyParams para que el frontend pueda volver a
//   renderizar el mismo mensaje en su propio idioma de UI actual.
type NotificationContent =
  | { literal: { title: string; body: string }; template?: undefined }
  | {
      literal?: undefined;
      template: {
        key: NotificationBodyKey;
        variant?: NotificationBodyVariant;
        params?: Record<string, string | number>;
      };
    };

export type CreateNotificationInput = {
  userId: string;
  type: NotificationType;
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
} & NotificationContent;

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
    let title: string;
    let body: string;
    let bodyKey: string | null = null;
    let bodyParams: Prisma.InputJsonValue | undefined;

    if (input.template) {
      // El idioma de quien DISPARA el evento no importa acá — solo el de
      // quien lo recibe, igual que shouldTranslate en translation.ts.
      const recipientProfile = await prisma.profile.findUnique({
        where: { userId: input.userId },
        select: { primaryLanguage: true },
      });
      const rendered = renderNotificationTemplate(
        input.template.key,
        recipientProfile?.primaryLanguage ?? null,
        input.template.variant ?? "default",
        input.template.params ?? {}
      );
      title = rendered.title;
      body = rendered.body;
      bodyKey = notificationBodyStorageKey(input.template.key, input.template.variant ?? "default");
      bodyParams = (input.template.params ?? {}) as Prisma.InputJsonValue;
    } else {
      title = input.literal.title;
      body = input.literal.body;
    }

    if (input.persist !== false) {
      const notification = await prisma.notification.create({
        data: {
          userId: input.userId,
          type: input.type,
          title,
          body,
          bodyKey,
          bodyParams,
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
          title,
          body,
          url: input.linkPath,
        })
      )
    );
  } catch (err) {
    console.error("createNotification failed", err);
  }
}
