import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { detectViolation } from "../../lib/contentFilter";
import { emitToUser } from "../../realtime/socket";
import { createNotification } from "../notifications/notifications.service";
import {
  affinityFromScore,
  createMatcher,
  type Affinity,
  type ProfileWithInterests,
} from "../discovery/discovery.router";
import { resolvePhotos } from "../profile/storage";

const PAGE_SIZE = 10;
const LIKES_POOL_SIZE = 200;

const likesQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  affinity: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
});

// orderedCandidateIds debe venir ya ordenado (más reciente primero) — Prisma no garantiza
// que `findMany({ where: { id: { in: [...] } } })` respete ese orden, así que se reconstruye
// después de traer los usuarios, en vez de confiar en el orden de retorno de la consulta.
async function buildLikesResponse(
  orderedCandidateIds: string[],
  myProfile: ProfileWithInterests,
  page: number,
  affinityFilter?: Affinity
) {
  if (orderedCandidateIds.length === 0) {
    return { items: [], total: 0, page, pageSize: PAGE_SIZE, hasMore: false };
  }

  const poolIds = orderedCandidateIds.slice(0, LIKES_POOL_SIZE);
  const orderIndex = new Map(poolIds.map((id, index) => [id, index]));

  const users = await prisma.user.findMany({
    where: { id: { in: poolIds } },
    include: {
      profile: { include: { interests: true } },
      photos: { orderBy: { order: "asc" } },
    },
  });

  const matcher = createMatcher(myProfile);

  const cards = (
    await Promise.all(
      users
        .filter((user) => user.profile)
        .map(async (user) => {
          const profile = user.profile!;
          const score =
            matcher.sharedInterests(profile).length +
            matcher.sharedIntentions(profile).length +
            matcher.sharedLanguages(profile).length;
          const photos = await resolvePhotos(user.photos);
          return {
            id: user.id,
            name: profile.name,
            country: profile.country ?? undefined,
            city: profile.city ?? undefined,
            photos,
            interests: [...profile.interests.map((interest) => interest.label), ...profile.customTags],
            affinity: affinityFromScore(score),
          };
        })
    )
  )
    .filter((card) => !affinityFilter || card.affinity === affinityFilter)
    .sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));

  const total = cards.length;
  const start = (page - 1) * PAGE_SIZE;
  const items = cards.slice(start, start + PAGE_SIZE);

  return { items, total, page, pageSize: PAGE_SIZE, hasMore: start + PAGE_SIZE < total };
}

async function loadBlockedIds(userId: string): Promise<Set<string>> {
  const blocks = await prisma.block.findMany({
    where: { OR: [{ userId }, { blockedUserId: userId }] },
    select: { userId: true, blockedUserId: true },
  });
  return new Set(blocks.map((block) => (block.userId === userId ? block.blockedUserId : block.userId)));
}

const router = Router();

router.get(
  "/received",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const { page, affinity } = likesQuerySchema.parse(req.query);

    const myProfile = await prisma.profile.findUnique({
      where: { userId },
      include: { interests: true },
    });
    if (!myProfile) throw new HttpError(400, "Complete your profile before browsing");

    // Gente que me dio like y que yo todavía no respondí (ni con like ni con pass). Como un
    // match requiere que yo también haya dado like, "ya le respondí" ya cubre ese caso —
    // no hace falta una exclusión de match aparte acá.
    const likedBy = await prisma.swipe.findMany({
      where: { toUserId: userId, action: "LIKE" },
      select: { fromUserId: true },
      orderBy: { createdAt: "desc" },
    });

    const myResponses = await prisma.swipe.findMany({
      where: { fromUserId: userId, toUserId: { in: likedBy.map((swipe) => swipe.fromUserId) } },
      select: { toUserId: true },
    });
    const respondedIds = new Set(myResponses.map((swipe) => swipe.toUserId));
    const blockedIds = await loadBlockedIds(userId);

    const pendingIds = likedBy
      .map((swipe) => swipe.fromUserId)
      .filter((id) => !respondedIds.has(id) && !blockedIds.has(id));

    res.json(await buildLikesResponse(pendingIds, myProfile, page, affinity));
  })
);

router.get(
  "/sent",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const { page, affinity } = likesQuerySchema.parse(req.query);

    const myProfile = await prisma.profile.findUnique({
      where: { userId },
      include: { interests: true },
    });
    if (!myProfile) throw new HttpError(400, "Complete your profile before browsing");

    const likedByMe = await prisma.swipe.findMany({
      where: { fromUserId: userId, action: "LIKE" },
      select: { toUserId: true },
      orderBy: { createdAt: "desc" },
    });

    // Una vez que hay match activo, esa persona pertenece a Matches/chat, no a "tus likes"
    // pendientes — mismo criterio de "match activo" que ya usa chat.router.ts.
    const matches = await prisma.match.findMany({
      where: { OR: [{ userAId: userId }, { userBId: userId }], unmatchedAt: null },
      select: { userAId: true, userBId: true },
    });
    const matchedIds = new Set(matches.map((match) => (match.userAId === userId ? match.userBId : match.userAId)));
    const blockedIds = await loadBlockedIds(userId);

    const pendingIds = likedByMe
      .map((swipe) => swipe.toUserId)
      .filter((id) => !matchedIds.has(id) && !blockedIds.has(id));

    res.json(await buildLikesResponse(pendingIds, myProfile, page, affinity));
  })
);

const messageRequestSchema = z.object({
  toUserId: z.string().min(1),
  body: z.string().trim().min(1).max(2000),
});

const VIOLATION_MESSAGE: Record<"phone_number" | "banned_word", string> = {
  phone_number: "No se permite compartir números de teléfono ni otras apps de mensajería.",
  banned_word: "El mensaje contiene contenido no permitido.",
};

// Solo se puede iniciar esto a alguien a quien ya le diste like (coincide con que el botón
// "Escribir mensaje" solo vive en la pestaña "Tus Likes") — crea un Match en estado PENDING
// (no ACTIVE, para no disparar el modal "¡Es un match!" antes de que sea mutuo de verdad) y
// el primer mensaje. Ver chat.gateway.ts para la lógica que sube el match a ACTIVE cuando
// la otra persona responde.
router.post(
  "/message-request",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { toUserId, body } = messageRequestSchema.parse(req.body);
    const userId = req.userId as string;

    if (toUserId === userId) throw new HttpError(400, "Cannot message yourself");

    const violation = await detectViolation(body);
    if (violation) throw new HttpError(400, VIOLATION_MESSAGE[violation]);

    const myLike = await prisma.swipe.findUnique({
      where: { fromUserId_toUserId: { fromUserId: userId, toUserId } },
    });
    if (!myLike || myLike.action !== "LIKE") {
      throw new HttpError(400, "Debes darle like a esta persona antes de escribirle");
    }

    // Esta ruta era la puerta por la que un bot decorativo terminaba en un chat
    // real: el único requisito era haberle dado like, y a un bot decorativo se
    // le puede dar like sin problema (swipes.router.ts registra el like y encola
    // su rechazo para más tarde). Sin este chequeo se creaba un Match PENDING
    // con un perfil que nunca debió pasar de ser decorado.
    //
    // Un mensaje previo al match con el bot DESTACADO tampoco tiene sentido: él
    // decide por su cuenta cuándo hacer match (npcSwipeScheduler.ts), así que se
    // bloquean todos los NPC por igual, no solo los decorativos.
    const target = await prisma.user.findUnique({ where: { id: toUserId }, select: { isNpc: true } });
    if (target?.isNpc) {
      throw new HttpError(400, "No puedes enviarle un mensaje a este perfil todavía");
    }

    const [userAId, userBId] = [userId, toUserId].sort();
    const existing = await prisma.match.findUnique({ where: { userAId_userBId: { userAId, userBId } } });
    if (existing?.status === "ACTIVE") {
      throw new HttpError(400, "Ya tienes un match con esta persona, usa el chat normal");
    }

    const match = await prisma.match.upsert({
      where: { userAId_userBId: { userAId, userBId } },
      create: { userAId, userBId, status: "PENDING" },
      update: {},
    });

    const message = await prisma.message.create({
      data: { matchId: match.id, senderId: userId, body },
    });

    emitToUser(userId, "message:new", message);
    emitToUser(toUserId, "message:new", message);
    emitToUser(toUserId, "match:request", { matchId: match.id });

    const senderProfile = await prisma.profile.findUnique({ where: { userId }, select: { name: true } });
    void createNotification({
      userId: toUserId,
      type: "MESSAGE_REQUEST",
      title: senderProfile?.name ?? "Nuevo mensaje",
      body,
      linkPath: `/matches/${match.id}`,
    });

    res.status(201).json({ matchId: match.id, message });
  })
);

export default router;
