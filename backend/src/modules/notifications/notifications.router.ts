import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { env, pushEnabled } from "../../config/env";

const PAGE_SIZE = 20;

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
});

const subscribeSchema = z.object({
  endpoint: z.string().min(1),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().min(1),
});

const router = Router();

router.get(
  "/",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { page } = listQuerySchema.parse(req.query);
    const userId = req.userId as string;
    const start = (page - 1) * PAGE_SIZE;

    const [items, total] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        skip: start,
        take: PAGE_SIZE,
      }),
      prisma.notification.count({ where: { userId } }),
    ]);

    res.json({ items, total, page, pageSize: PAGE_SIZE, hasMore: start + PAGE_SIZE < total });
  })
);

router.get(
  "/unread-count",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const count = await prisma.notification.count({
      where: { userId: req.userId as string, read: false },
    });
    res.json({ count });
  })
);

router.post(
  "/:id/read",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const notification = await prisma.notification.findUnique({ where: { id: req.params.id } });
    if (!notification || notification.userId !== req.userId) {
      throw new HttpError(404, "Notification not found");
    }
    const updated = await prisma.notification.update({
      where: { id: notification.id },
      data: { read: true },
    });
    res.json(updated);
  })
);

router.post(
  "/read-all",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: { userId: req.userId as string, read: false },
      data: { read: true },
    });
    res.status(204).send();
  })
);

export default router;

export const pushRouter = Router();

pushRouter.get(
  "/vapid-public-key",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (_req, res) => {
    if (!pushEnabled) throw new HttpError(503, "Push notifications are not configured");
    res.json({ publicKey: env.VAPID_PUBLIC_KEY });
  })
);

// El permiso del navegador ("granted") y "esta cuenta tiene una suscripción
// guardada" son cosas distintas — se puede tener el permiso sin que el POST
// /subscribe haya llegado a completarse nunca (falló a medio camino, o el
// permiso se concedió en otra cuenta de este mismo navegador). El frontend usa
// esto para saber el estado real en vez de asumirlo del permiso.
pushRouter.get(
  "/subscription-status",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const count = await prisma.pushSubscription.count({ where: { userId: req.userId as string } });
    res.json({ subscribed: count > 0 });
  })
);

pushRouter.post(
  "/subscribe",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { endpoint, keys } = subscribeSchema.parse(req.body);
    const userId = req.userId as string;

    // El upsert original reasignaba `userId` a quien fuera que llamara con un
    // endpoint existente, sin comprobar dueño — si alguien llegaba a conocer
    // el endpoint de otra cuenta (no es adivinable, pero puede filtrarse por
    // logs o un dispositivo compartido), podía robarle la suscripción y
    // empezar a recibir sus notificaciones. Un endpoint que ya es de otra
    // cuenta se reemplaza en vez de reasignarse.
    const existing = await prisma.pushSubscription.findUnique({ where: { endpoint } });
    if (existing && existing.userId !== userId) {
      await prisma.pushSubscription.delete({ where: { endpoint } });
    }

    const subscription = await prisma.pushSubscription.upsert({
      where: { endpoint },
      create: { userId, endpoint, p256dh: keys.p256dh, auth: keys.auth },
      update: { p256dh: keys.p256dh, auth: keys.auth },
    });

    res.status(201).json({ id: subscription.id });
  })
);

pushRouter.post(
  "/unsubscribe",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { endpoint } = unsubscribeSchema.parse(req.body);
    await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: req.userId as string } });
    res.status(204).send();
  })
);
