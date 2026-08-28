import { prisma } from "./prisma";
import { createNotification } from "../modules/notifications/notifications.service";
import { createMatcher, type ProfileWithInterests } from "../modules/discovery/discovery.router";

// Mismo patrón que campaignSender.ts/npcSwipeScheduler.ts (Postgres, sin
// cola), pero mucho más espaciado — esto es un empujón humano ("da el
// primer paso", "mira a quién te pareces"), no una reacción en tiempo real.
const TICK_MS = 30 * 60 * 1000;
const PENDING_MATCH_DELAY_MS = 3 * 60 * 60 * 1000;
const PENDING_MATCH_BATCH_SIZE = 100;
const RECOMMENDATION_MIN_SHARED_INTERESTS = 5;
const RECOMMENDATION_BATCH_SIZE = 20;
const RECOMMENDATION_CANDIDATE_POOL_SIZE = 50;

let timer: NodeJS.Timeout | null = null;
let shuttingDown = false;

async function nudgePendingMatches(): Promise<void> {
  const matches = await prisma.match.findMany({
    where: {
      status: "ACTIVE",
      unmatchedAt: null,
      firstMessageNudgeSentAt: null,
      createdAt: { lt: new Date(Date.now() - PENDING_MATCH_DELAY_MS) },
      messages: { none: {} },
    },
    include: {
      userA: { select: { id: true, isNpc: true, profile: { select: { name: true } } } },
      userB: { select: { id: true, isNpc: true, profile: { select: { name: true } } } },
    },
    take: PENDING_MATCH_BATCH_SIZE,
  });

  for (const match of matches) {
    try {
      // Un NPC nunca lee notificaciones — si el match es con el bot
      // destacado, se avisa solo al lado humano (mismo criterio ya usado
      // para la notificación de LIKE en swipes.router.ts).
      const participants = [match.userA, match.userB].filter((user) => !user.isNpc);
      for (const user of participants) {
        const other = user.id === match.userA.id ? match.userB : match.userA;
        void createNotification({
          userId: user.id,
          type: "PENDING_MATCH",
          title: "Fechazo pendiente",
          body: `${other.profile?.name ?? "Tu match"} también quiere conocerte. ¡Da el primer paso!`,
          linkPath: `/matches/${match.id}`,
        });
      }
      await prisma.match.update({ where: { id: match.id }, data: { firstMessageNudgeSentAt: new Date() } });
    } catch (err) {
      console.error("engagementNudges: nudgePendingMatches failed for match", match.id, err);
    }
  }
}

async function nudgeRecommendations(): Promise<void> {
  const profiles = await prisma.profile.findMany({
    where: { user: { isNpc: false, suspendedAt: null } },
    include: { interests: true },
    orderBy: [{ lastRecommendationCheckAt: { sort: "asc", nulls: "first" } }],
    take: RECOMMENDATION_BATCH_SIZE,
  });

  for (const profile of profiles) {
    try {
      await nudgeOneRecommendation(profile);
    } catch (err) {
      console.error("engagementNudges: nudgeRecommendations failed for user", profile.userId, err);
    } finally {
      // Se actualiza haya o no haya salido recomendación — así el ciclo
      // sigue avanzando por todo el roster en vez de quedarse atascado
      // reintentando a la misma persona sin candidatos buenos.
      await prisma.profile
        .update({ where: { userId: profile.userId }, data: { lastRecommendationCheckAt: new Date() } })
        .catch(() => {});
    }
  }
}

async function nudgeOneRecommendation(profile: ProfileWithInterests): Promise<void> {
  const userId = profile.userId;

  const [swiped, blocks, alreadyRecommended] = await Promise.all([
    prisma.swipe.findMany({ where: { fromUserId: userId }, select: { toUserId: true } }),
    prisma.block.findMany({
      where: { OR: [{ userId }, { blockedUserId: userId }] },
      select: { userId: true, blockedUserId: true },
    }),
    prisma.recommendationSent.findMany({ where: { userId }, select: { candidateId: true } }),
  ]);

  const excludedIds = new Set<string>([
    userId,
    ...swiped.map((s) => s.toUserId),
    ...blocks.map((b) => (b.userId === userId ? b.blockedUserId : b.userId)),
    ...alreadyRecommended.map((r) => r.candidateId),
  ]);

  const candidates = await prisma.user.findMany({
    where: { id: { notIn: Array.from(excludedIds) }, isNpc: false, suspendedAt: null },
    include: { profile: { include: { interests: true } } },
    take: RECOMMENDATION_CANDIDATE_POOL_SIZE,
  });

  const matcher = createMatcher(profile);
  let best: { candidateId: string; name: string; sharedCount: number } | null = null;
  for (const candidate of candidates) {
    if (!candidate.profile) continue;
    const sharedCount = matcher.sharedInterests(candidate.profile).length;
    if (sharedCount >= RECOMMENDATION_MIN_SHARED_INTERESTS && (!best || sharedCount > best.sharedCount)) {
      best = { candidateId: candidate.id, name: candidate.profile.name, sharedCount };
    }
  }
  if (!best) return;

  await prisma.recommendationSent.create({ data: { userId, candidateId: best.candidateId } });
  void createNotification({
    userId,
    type: "RECOMMENDATION",
    title: "Nueva recomendación",
    body: `Tú y ${best.name} comparten ${best.sharedCount} intereses. Puede ser una buena conversación para empezar.`,
    linkPath: `/discover/${best.candidateId}`,
  });
}

async function runTick(): Promise<void> {
  await nudgePendingMatches();
  await nudgeRecommendations();
}

// Exportado (a diferencia de campaignSender.ts/npcSwipeScheduler.ts, que
// solo exportan start/stop) porque TICK_MS acá es de 30 minutos — esperar
// un tick real en una verificación en vivo no es práctico, así que se
// invoca directo.
export const runEngagementNudgesTick = runTick;

async function scheduleNext(): Promise<void> {
  if (shuttingDown) return;
  try {
    await runTick();
  } catch (err) {
    console.error("engagementNudges tick failed", err);
  }
  if (!shuttingDown) {
    timer = setTimeout(() => void scheduleNext(), TICK_MS);
  }
}

export function startEngagementNudges(): void {
  if (timer) return;
  timer = setTimeout(() => void scheduleNext(), TICK_MS);
}

export function stopEngagementNudges(): void {
  shuttingDown = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
