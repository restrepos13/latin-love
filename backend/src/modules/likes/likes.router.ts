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

export default router;
