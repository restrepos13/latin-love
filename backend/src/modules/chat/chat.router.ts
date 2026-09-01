import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { isUserOnline } from "../../realtime/presence";
import { toPublicPhotoUrl } from "../profile/storage";
import { findParticipantMatch } from "./chat.gateway";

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

    // Un match con alguien bloqueado (en cualquier dirección) desaparece de
    // la lista — bloquear ya no debe dejar la conversación visible ni
    // seguir generando notificaciones de mensajes nuevos.
    const blocks = await prisma.block.findMany({
      where: { OR: [{ userId }, { blockedUserId: userId }] },
      select: { userId: true, blockedUserId: true },
    });
    const blockedUserIds = new Set(blocks.map((b) => (b.userId === userId ? b.blockedUserId : b.userId)));

    const matches = await prisma.match.findMany({
      where: {
        OR: [{ userAId: userId }, { userBId: userId }],
        unmatchedAt: null,
        AND: [
          { userAId: blockedUserIds.size ? { notIn: Array.from(blockedUserIds) } : undefined },
          { userBId: blockedUserIds.size ? { notIn: Array.from(blockedUserIds) } : undefined },
        ],
      },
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
            country: other.profile?.country ?? null,
            city: other.profile?.city ?? null,
            primaryLanguage: other.profile?.primaryLanguage ?? null,
          },
          lastMessage: match.messages[0] ?? null,
        };
      })
    );

    // Por actividad, no por cuándo se hizo el match — una conversación con un
    // mensaje de hace un minuto debe verse antes que un match de ayer sin
    // mensajes. `orderBy: createdAt` arriba solo da el orden estable de
    // partida para los matches sin mensajes todavía.
    result.sort((a, b) => {
      const aTime = new Date(a.lastMessage?.createdAt ?? a.createdAt).getTime();
      const bTime = new Date(b.lastMessage?.createdAt ?? b.createdAt).getTime();
      return bTime - aTime;
    });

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

    // findParticipantMatch (chat.gateway.ts) ya cubre "existe, no unmatched,
    // soy participante, nadie bloqueó a nadie" en un solo lugar — evita
    // repetir esa regla una tercera vez con el riesgo de que una de las
    // copias se quede desactualizada (como pasaba con el chequeo de bloqueo).
    const accessible = await findParticipantMatch(req.params.id, userId);
    if (!accessible) throw new HttpError(404, "Match not found");

    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      include: {
        userA: { include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } } },
        userB: { include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } } },
      },
    });
    if (!match) throw new HttpError(404, "Match not found");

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
        country: other.profile?.country ?? null,
        city: other.profile?.city ?? null,
        primaryLanguage: other.profile?.primaryLanguage ?? null,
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

    const match = await findParticipantMatch(req.params.id, userId);
    if (!match) throw new HttpError(404, "Match not found");

    const page = await prisma.message.findMany({
      where: { matchId: match.id },
      // Desempate por `id` además de `createdAt`: dos mensajes en el mismo
      // milisegundo (posible, createdAt es timestamp(3)) dejaban la posición
      // del cursor ambigua — sin esto, la página siguiente podía saltarse o
      // repetir uno de esos mensajes empatados.
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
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
