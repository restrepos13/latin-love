import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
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

  // La afinidad se calcula para todo el pool (barato: solo cuenta señales ya
  // cargadas en memoria) porque el filtro y el total dependen de eso — pero
  // resolvePhotos (firma una URL de S3 por foto) se pospone hasta después de
  // paginar. Antes se firmaban hasta LIKES_POOL_SIZE=200 fotos para devolver
  // una sola página de 10, un desperdicio que crece con cada like que exista
  // en el sistema.
  const scored = users
    .filter((user) => user.profile)
    .map((user) => {
      const profile = user.profile!;
      const score =
        matcher.sharedInterests(profile).length +
        matcher.sharedIntentions(profile).length +
        matcher.sharedLanguages(profile).length;
      return {
        id: user.id,
        name: profile.name,
        country: profile.country ?? undefined,
        city: profile.city ?? undefined,
        photos: user.photos,
        interests: [...profile.interests.map((interest) => interest.label), ...profile.customTags],
        affinity: affinityFromScore(score),
      };
    })
    .filter((card) => !affinityFilter || card.affinity === affinityFilter)
    .sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));

  const total = scored.length;
  const start = (page - 1) * PAGE_SIZE;
  const items = await Promise.all(
    scored.slice(start, start + PAGE_SIZE).map(async (card) => ({ ...card, photos: await resolvePhotos(card.photos) }))
  );

  return { items, total, page, pageSize: PAGE_SIZE, hasMore: start + PAGE_SIZE < total };
}

async function loadBlockedIds(userId: string): Promise<Set<string>> {
  const blocks = await prisma.block.findMany({
    where: { OR: [{ userId }, { blockedUserId: userId }] },
    select: { userId: true, blockedUserId: true },
  });
  return new Set(blocks.map((block) => (block.userId === userId ? block.blockedUserId : block.userId)));
}

// Separa mis likes enviados en "todavía sin respuesta" (/sent) vs "ya me
// rechazaron de vuelta" (/archived) — antes /sent no miraba el Swipe inverso
// en absoluto, así que alguien que ya te dijo que no (un bot decorativo,
// vía npcSwipeScheduler.ts, o una persona real) se quedaba ahí para
// siempre, indistinguible de alguien que simplemente no ha respondido.
async function partitionSentLikes(userId: string): Promise<{ pendingIds: string[]; archivedIds: string[] }> {
  const likedByMe = await prisma.swipe.findMany({
    where: { fromUserId: userId, action: "LIKE" },
    select: { toUserId: true },
    orderBy: { createdAt: "desc" },
  });
  const likedIds = likedByMe.map((swipe) => swipe.toUserId);

  const [matches, blockedIds, rejections] = await Promise.all([
    prisma.match.findMany({
      where: { OR: [{ userAId: userId }, { userBId: userId }], unmatchedAt: null },
      select: { userAId: true, userBId: true },
    }),
    loadBlockedIds(userId),
    prisma.swipe.findMany({
      where: { fromUserId: { in: likedIds }, toUserId: userId, action: "PASS" },
      select: { fromUserId: true },
    }),
  ]);
  const matchedIds = new Set(matches.map((match) => (match.userAId === userId ? match.userBId : match.userAId)));
  const rejectedIds = new Set(rejections.map((swipe) => swipe.fromUserId));

  const pendingIds: string[] = [];
  const archivedIds: string[] = [];
  for (const id of likedIds) {
    if (matchedIds.has(id) || blockedIds.has(id)) continue;
    (rejectedIds.has(id) ? archivedIds : pendingIds).push(id);
  }
  return { pendingIds, archivedIds };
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

    const { pendingIds } = await partitionSentLikes(userId);
    res.json(await buildLikesResponse(pendingIds, myProfile, page, affinity));
  })
);

// Gente a la que le diste like y ya te rechazó de vuelta — separado de /sent
// para que "Tus Likes" solo muestre lo que sigue genuinamente pendiente.
router.get(
  "/archived",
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

    const { archivedIds } = await partitionSentLikes(userId);
    res.json(await buildLikesResponse(archivedIds, myProfile, page, affinity));
  })
);

export default router;
