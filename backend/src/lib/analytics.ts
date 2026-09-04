import { prisma } from "./prisma";

const DAY_MS = 24 * 60 * 60 * 1000;

// Mismo criterio que USAGE_CHART_TZ_OFFSET_MS en admin.router.ts (gráfico de
// gasto de IA): se traen los timestamps crudos y se agrupan por día en JS en
// vez de un GROUP BY en SQL — a este volumen (app en etapa temprana, no
// millones de filas) es más simple y evita duplicar la lógica de bucketing en
// SQL crudo. Si el volumen crece mucho, esto es lo primero que habría que
// migrar a agregación en la base.
function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function bucketByDay(timestamps: Date[]): { date: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const ts of timestamps) {
    const key = dayKey(ts);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }));
}

// "Actividad real" = de una persona real (no bot), en cualquiera de las tres
// señales de uso genuino de la app — swipear, escribir un mensaje, o publicar
// en Comunidad. Se usa igual para "usuarios activos" y para retención, así
// las dos métricas del dashboard significan lo mismo cuando dicen "activo".
async function fetchActivityTimestamps(userIds: string[], since: Date): Promise<Map<string, Date[]>> {
  const byUser = new Map<string, Date[]>();
  function add(userId: string, createdAt: Date) {
    const list = byUser.get(userId);
    if (list) list.push(createdAt);
    else byUser.set(userId, [createdAt]);
  }

  const [swipes, messages, questions, comments] = await Promise.all([
    prisma.swipe.findMany({
      where: { fromUserId: { in: userIds }, createdAt: { gte: since } },
      select: { fromUserId: true, createdAt: true },
    }),
    prisma.message.findMany({
      where: { senderId: { in: userIds }, createdAt: { gte: since } },
      select: { senderId: true, createdAt: true },
    }),
    prisma.communityQuestion.findMany({
      where: { authorId: { in: userIds }, createdAt: { gte: since } },
      select: { authorId: true, createdAt: true },
    }),
    prisma.communityComment.findMany({
      where: { authorId: { in: userIds }, createdAt: { gte: since } },
      select: { authorId: true, createdAt: true },
    }),
  ]);

  for (const s of swipes) add(s.fromUserId, s.createdAt);
  for (const m of messages) add(m.senderId, m.createdAt);
  for (const q of questions) add(q.authorId, q.createdAt);
  for (const c of comments) add(c.authorId, c.createdAt);

  return byUser;
}

// Cohorte de ancho 7 días terminando exactamente `days` atrás — le da a cada
// usuario de la cohorte AL MENOS `days` días completos para haber vuelto,
// sin necesitar una consulta por usuario con su propio corte exacto. Con
// pocos usuarios reales (app en etapa temprana) un ancho de cohorte más
// angosto daría cohortes vacías casi todos los días.
async function computeRetention(days: number, now: Date): Promise<{ cohortSize: number; retained: number; rate: number | null }> {
  const cohortEnd = new Date(now.getTime() - days * DAY_MS);
  const cohortStart = new Date(cohortEnd.getTime() - 7 * DAY_MS);

  const cohortUsers = await prisma.user.findMany({
    where: { role: "USER", isNpc: false, createdAt: { gte: cohortStart, lt: cohortEnd } },
    select: { id: true, createdAt: true },
  });
  if (cohortUsers.length === 0) return { cohortSize: 0, retained: 0, rate: null };

  const activityByUser = await fetchActivityTimestamps(
    cohortUsers.map((u) => u.id),
    cohortStart
  );

  let retained = 0;
  for (const user of cohortUsers) {
    const threshold = new Date(user.createdAt.getTime() + days * DAY_MS);
    const activity = activityByUser.get(user.id) ?? [];
    if (activity.some((ts) => ts >= threshold)) retained += 1;
  }

  return { cohortSize: cohortUsers.length, retained, rate: retained / cohortUsers.length };
}

export interface AnalyticsOverview {
  windowDays: number;
  signups: { total: number; byDay: { date: string; count: number }[] };
  onboarding: { completedProfiles: number; totalRegistered: number; rate: number | null };
  swipes: {
    total: number;
    likes: number;
    passes: number;
    byDay: { date: string; likes: number; passes: number }[];
  };
  matches: { total: number; byDay: { date: string; count: number }[] };
  messages: { total: number; byDay: { date: string; count: number }[] };
  activeUsers: { dau: number; wau: number; mau: number };
  retention: {
    d1: { cohortSize: number; retained: number; rate: number | null };
    d7: { cohortSize: number; retained: number; rate: number | null };
    d30: { cohortSize: number; retained: number; rate: number | null };
  };
  community: { questions: number; comments: number; likes: number };
}

export async function getAnalyticsOverview(windowDays: number): Promise<AnalyticsOverview> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - windowDays * DAY_MS);
  const realUserFilter = { role: "USER" as const, isNpc: false };

  const [
    signupTimestamps,
    totalRegistered,
    completedProfiles,
    swipeRows,
    matchTimestamps,
    messageRows,
    communityQuestionCount,
    communityCommentCount,
    communityLikeCount,
    dauActivity,
    wauActivity,
    mauActivity,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { ...realUserFilter, createdAt: { gte: windowStart } },
      select: { createdAt: true },
    }),
    prisma.user.count({ where: realUserFilter }),
    prisma.user.count({ where: { ...realUserFilter, profile: { isNot: null } } }),
    // fromUser filtrado a personas reales — un swipe de un NPC (Descubrir de
    // un bot decorativo, o el auto-swipe del personaje destacado) no es
    // "comportamiento de las personas", es el motor narrativo de la app.
    prisma.swipe.findMany({
      where: { createdAt: { gte: windowStart }, fromUser: realUserFilter },
      select: { action: true, createdAt: true },
    }),
    prisma.match.findMany({
      where: { createdAt: { gte: windowStart } },
      select: { createdAt: true },
    }),
    prisma.message.findMany({
      where: { createdAt: { gte: windowStart }, sender: realUserFilter },
      select: { createdAt: true },
    }),
    prisma.communityQuestion.count({ where: { createdAt: { gte: windowStart } } }),
    prisma.communityComment.count({ where: { createdAt: { gte: windowStart } } }),
    prisma.communityLike.count({ where: { createdAt: { gte: windowStart } } }),
    fetchActiveUserCount(new Date(now.getTime() - 1 * DAY_MS)),
    fetchActiveUserCount(new Date(now.getTime() - 7 * DAY_MS)),
    fetchActiveUserCount(new Date(now.getTime() - 30 * DAY_MS)),
  ]);

  const likeRows = swipeRows.filter((s) => s.action === "LIKE");
  const passRows = swipeRows.filter((s) => s.action === "PASS");
  const swipesByDayLikes = new Map(bucketByDay(likeRows.map((r) => r.createdAt)).map((r) => [r.date, r.count]));
  const swipesByDayPasses = new Map(bucketByDay(passRows.map((r) => r.createdAt)).map((r) => [r.date, r.count]));
  const allSwipeDays = new Set([...swipesByDayLikes.keys(), ...swipesByDayPasses.keys()]);

  const [d1, d7, d30] = await Promise.all([computeRetention(1, now), computeRetention(7, now), computeRetention(30, now)]);

  return {
    windowDays,
    signups: { total: signupTimestamps.length, byDay: bucketByDay(signupTimestamps.map((u) => u.createdAt)) },
    onboarding: {
      completedProfiles,
      totalRegistered,
      rate: totalRegistered > 0 ? completedProfiles / totalRegistered : null,
    },
    swipes: {
      total: swipeRows.length,
      likes: likeRows.length,
      passes: passRows.length,
      byDay: [...allSwipeDays].sort().map((date) => ({
        date,
        likes: swipesByDayLikes.get(date) ?? 0,
        passes: swipesByDayPasses.get(date) ?? 0,
      })),
    },
    matches: { total: matchTimestamps.length, byDay: bucketByDay(matchTimestamps.map((m) => m.createdAt)) },
    messages: { total: messageRows.length, byDay: bucketByDay(messageRows.map((m) => m.createdAt)) },
    activeUsers: { dau: dauActivity, wau: wauActivity, mau: mauActivity },
    retention: { d1, d7, d30 },
    community: { questions: communityQuestionCount, comments: communityCommentCount, likes: communityLikeCount },
  };
}

// Usuarios reales distintos con al menos una señal de actividad desde `since`
// — no exige que ya existieran antes de `since` (a diferencia de retención,
// acá cualquier actividad cuenta, incluida la del día de registro).
async function fetchActiveUserCount(since: Date): Promise<number> {
  const realUserFilter = { role: "USER" as const, isNpc: false };
  const [swipers, senders, authors, commenters] = await Promise.all([
    prisma.swipe.findMany({
      where: { createdAt: { gte: since }, fromUser: realUserFilter },
      select: { fromUserId: true },
      distinct: ["fromUserId"],
    }),
    prisma.message.findMany({
      where: { createdAt: { gte: since }, sender: realUserFilter },
      select: { senderId: true },
      distinct: ["senderId"],
    }),
    prisma.communityQuestion.findMany({
      where: { createdAt: { gte: since }, author: realUserFilter },
      select: { authorId: true },
      distinct: ["authorId"],
    }),
    prisma.communityComment.findMany({
      where: { createdAt: { gte: since }, author: realUserFilter },
      select: { authorId: true },
      distinct: ["authorId"],
    }),
  ]);

  const uniqueIds = new Set<string>();
  for (const row of swipers) uniqueIds.add(row.fromUserId);
  for (const row of senders) uniqueIds.add(row.senderId);
  for (const row of authors) uniqueIds.add(row.authorId);
  for (const row of commenters) uniqueIds.add(row.authorId);
  return uniqueIds.size;
}
