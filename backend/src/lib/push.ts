import webpush from "web-push";
import { env, pushEnabled } from "../config/env";
import { prisma } from "./prisma";

if (pushEnabled) {
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY as string, env.VAPID_PRIVATE_KEY as string);
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

interface StoredSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

// Si el navegador ya no reconoce la suscripción (404/410 — el usuario
// desinstaló, borró datos del sitio, etc.), se borra en vez de reintentar para
// siempre. Cualquier otro fallo (red, servicio de push caído) se ignora — una
// notificación push nunca debe poder tumbar el flujo que la disparó.
export async function sendPushNotification(
  subscription: StoredSubscription,
  payload: PushPayload
): Promise<void> {
  if (!pushEnabled) return;

  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload)
    );
  } catch (err) {
    const statusCode = (err as { statusCode?: number }).statusCode;
    if (statusCode === 404 || statusCode === 410) {
      await prisma.pushSubscription.delete({ where: { id: subscription.id } }).catch(() => {});
    } else {
      console.error("sendPushNotification failed", err);
    }
  }
}
