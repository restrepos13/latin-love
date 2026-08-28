import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { isUserOnline } from "../../realtime/presence";
import { toPublicPhotoUrl } from "../profile/storage";

const messagesQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().positive().max(50).default(20),
});

const router = Router();

router.get(
  "/",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;

    const matches = await prisma.match.findMany({
      where: { OR: [{ userAId: userId }, { userBId: userId }], unmatchedAt: null },
      include: {
        userA: { include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } } },
        userB: { include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } } },
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
        _count: { select: { messages: { where: { senderId: { not: userId }, readAt: null } } } },
      },
      orderBy: { createdAt: "desc" },
    });

    const result = await Promise.all(
      matches.map(async (match) => {
        const other = match.userAId === userId ? match.userB : match.userA;
        const rawPhotoUrl = other.photos[0]?.url ?? null;
        return {
          id: match.id,
          createdAt: match.createdAt,
          status: match.status,
          unreadCount: match._count.messages,
          otherUser: {
            id: other.id,
            name: other.profile?.name ?? null,
            photoUrl: rawPhotoUrl ? await toPublicPhotoUrl(rawPhotoUrl) : null,
            isOnline: isUserOnline(other.id),
          },
          lastMessage: match.messages[0] ?? null,
        };
      })
    );

    res.json(result);
  })
);

// Resuelve un solo match a partir de su id — lo necesita el frontend cuando
// solo tiene el matchId (ej. desde una notificación de MATCH/PENDING_MATCH)
// y necesita saber quién es el otro participante, sin traer la lista
// completa de matches solo para encontrar uno.
router.get(
  "/:id",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;

    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      include: {
        userA: { include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } } },
        userB: { include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } } },
      },
    });
    if (!match || match.unmatchedAt) throw new HttpError(404, "Match not found");
    if (match.userAId !== userId && match.userBId !== userId) throw new HttpError(404, "Match not found");

    const other = match.userAId === userId ? match.userB : match.userA;
    const rawPhotoUrl = other.photos[0]?.url ?? null;
    res.json({
      id: match.id,
      status: match.status,
      otherUser: {
        id: other.id,
        name: other.profile?.name ?? null,
        photoUrl: rawPhotoUrl ? await toPublicPhotoUrl(rawPhotoUrl) : null,
        isOnline: isUserOnline(other.id),
      },
    });
  })
);

router.get(
  "/:id/messages",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const { cursor, limit } = messagesQuerySchema.parse(req.query);

    const match = await prisma.match.findUnique({ where: { id: req.params.id } });
    if (!match || (match.userAId !== userId && match.userBId !== userId)) {
      throw new HttpError(403, "Not a participant of this match");
    }

    const page = await prisma.message.findMany({
      where: { matchId: match.id },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = page.length > limit;
    const messages = page.slice(0, limit);

    res.json({
      messages: messages.reverse(),
      nextCursor: hasMore ? messages[0].id : null,
    });
  })
);

export default router;
