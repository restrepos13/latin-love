import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { emitToUser } from "../../realtime/socket";
import { createNotification } from "../notifications/notifications.service";

const swipeSchema = z.object({
  toUserId: z.string().min(1),
  action: z.enum(["LIKE", "PASS"]),
});

const router = Router();

router.post(
  "/",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { toUserId, action } = swipeSchema.parse(req.body);
    const fromUserId = req.userId as string;

    if (fromUserId === toUserId) throw new HttpError(400, "Cannot swipe on yourself");

    await prisma.swipe.upsert({
      where: { fromUserId_toUserId: { fromUserId, toUserId } },
      create: { fromUserId, toUserId, action },
      update: { action },
    });

    if (action !== "LIKE") return res.json({ matched: false });

    const toUser = await prisma.user.findUnique({ where: { id: toUserId }, select: { isNpc: true } });
    if (toUser?.isNpc) {
      await prisma.swipe.upsert({
        where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: fromUserId } },
        create: { fromUserId: toUserId, toUserId: fromUserId, action: "LIKE" },
        update: { action: "LIKE" },
      });
    }

    const reverseLike = await prisma.swipe.findUnique({
      where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: fromUserId } },
    });

    if (!reverseLike || reverseLike.action !== "LIKE") {
      if (!toUser?.isNpc) {
        const fromProfile = await prisma.profile.findUnique({
          where: { userId: fromUserId },
          select: { name: true },
        });
        void createNotification({
          userId: toUserId,
          type: "LIKE",
          title: "Le gustas a alguien",
          body: fromProfile?.name ? `${fromProfile.name} te dio like.` : "Alguien te dio like.",
          linkPath: `/discover/${fromUserId}`,
        });
      }
      return res.json({ matched: false });
    }

    const [userAId, userBId] = [fromUserId, toUserId].sort();

    // El reverseLike check de arriba ya garantiza que el like es mutuo acá, así que si
    // existía un Match PENDING (de un mensaje previo al match, ver likes.router.ts /
    // message-request) se sube a ACTIVE en vez de dejarlo pegado — sin esto, alguien podía
    // darle like de vuelta al remitente desde "Te dieron Like" (ese Swipe ya existe: el
    // remitente tuvo que darte like primero para poder escribirte) y el match nunca se
    // activaba porque este upsert no tocaba `status`.
    const match = await prisma.match.upsert({
      where: { userAId_userBId: { userAId, userBId } },
      create: { userAId, userBId },
      update: { status: "ACTIVE" },
    });

    const [userA, userB] = await Promise.all([
      prisma.user.findUnique({
        where: { id: match.userAId },
        include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } },
      }),
      prisma.user.findUnique({
        where: { id: match.userBId },
        include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } },
      }),
    ]);

    function matchPayloadFor(userId: string) {
      const other = match.userAId === userId ? userB : userA;
      return {
        id: match.id,
        status: match.status,
        otherUser: {
          id: other?.id,
          name: other?.profile?.name ?? null,
          photoUrl: other?.photos[0]?.url ?? null,
        },
      };
    }

    emitToUser(fromUserId, "match:new", { match: matchPayloadFor(fromUserId) });
    emitToUser(toUserId, "match:new", { match: matchPayloadFor(toUserId) });

    for (const userId of [fromUserId, toUserId]) {
      const otherName = matchPayloadFor(userId).otherUser.name ?? "alguien";
      void createNotification({
        userId,
        type: "MATCH",
        title: "¡Nuevo match!",
        body: `Hiciste match con ${otherName}.`,
        linkPath: `/matches/${match.id}`,
      });
    }

    return res.json({ matched: true, match: matchPayloadFor(fromUserId) });
  })
);

export default router;
