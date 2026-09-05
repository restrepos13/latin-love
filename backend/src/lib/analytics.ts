import type { Prisma } from "@prisma/client";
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

// Todos los días entre `start` y `end` (inclusive), sin huecos — necesario
// para que un gráfico "por día" sea una línea de tiempo real: sin esto, un
// período con actividad solo en 2 de 30 días mostraba apenas 2 barras
// pegadas una a la otra, indistinguibles de dos días consecutivos.
function dateKeysInRange(start: Date, end: Date): string[] {
  const keys: string[] = [];
  const cursor = new Date(start);
  cursor.setUTCHours(0, 0, 0, 0);
  const endKey = dayKey(end);
  while (dayKey(cursor) <= endKey) {
    keys.push(dayKey(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return keys;
}

function bucketByDay(timestamps: Date[], windowStart: Date, now: Date): { date: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const key of dateKeysInRange(windowStart, now)) counts.set(key, 0);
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
  demographics: {
    // Por perfil completo, sin ventana de tiempo — "¿quién está en la app
    // hoy?", no "quién se registró en los últimos N días" (eso ya lo cubre
    // signups.byDay).
    gender: { gender: string; count: number }[];
    // Por ACTIVIDAD dentro de la ventana seleccionada (swipe/mensaje/
    // comunidad), no por registro — "país que más interactúa" es sobre uso,
    // no sobre dónde se registró la gente alguna vez.
    countryActivity: { country: string; count: number }[];
    // "Qué buscan" — Profile.intentions es un array (una persona puede
    // marcar varias), así que la suma de counts acá puede superar el total
    // de perfiles. Igual que gender, sin ventana de tiempo.
    intentions: { intention: string; count: number }[];
  };
  // Personajes con matchBehavior FEATURED_MATCH (hoy, uno solo: María José) —
  // de qué país es la gente que más conversa con ellos, por volumen de
  // mensajes dentro de la ventana seleccionada.
  featuredNpcByCountry: { country: string; messageCount: number; userCount: number }[];
  // Dónde se quedan las personas entre "se registró" y "empezó a poder
  // hacer match" — ver fetchSignupFunnel. Sí depende de la ventana
  // seleccionada (a diferencia de onboarding.rate arriba, que es histórico).
  funnel: {
    total: number;
    neverStarted: number;
    startedIncomplete: number;
    completedNoActivity: number;
    reachedDiscover: number;
  };
  // De dónde vino la gente que se registró en la ventana seleccionada — ver
  // User.signupSource. Cuentas de antes de que existiera este campo tienen
  // el valor null, y se cuentan acá como "direct" (mejor suposición para una
  // visita de antes de que existiera el rastreo).
  signupSources: { source: string; count: number }[];
}

// Por perfil completo — no depende de la ventana de días, es "quién está en
// la app hoy".
async function fetchGenderBreakdown(): Promise<{ gender: string; count: number }[]> {
  const rows = await prisma.profile.groupBy({
    by: ["gender"],
    where: { user: { role: "USER", isNpc: false } },
    _count: { _all: true },
  });
  return rows.map((r) => ({ gender: r.gender, count: r._count._all })).sort((a, b) => b.count - a.count);
}

// Intentions es un array (`Intention[]`) — un groupBy normal de Prisma no lo
// desarma, así que se trae cada perfil y se cuenta a mano en JS (mismo
// criterio de "bajo volumen, no hace falta SQL crudo" que el resto de este
// archivo).
async function fetchIntentionsBreakdown(): Promise<{ intention: string; count: number }[]> {
  const profiles = await prisma.profile.findMany({
    where: { user: { role: "USER", isNpc: false } },
    select: { intentions: true },
  });
  const counts = new Map<string, number>();
  for (const p of profiles) {
    for (const intention of p.intentions) {
      counts.set(intention, (counts.get(intention) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([intention, count]) => ({ intention, count }));
}

export interface CountryDetail {
  country: string;
  totalProfiles: number;
  gender: { gender: string; count: number }[];
  intentions: { intention: string; count: number }[];
}

// Detalle bajo demanda para un país puntual (clic en el mapa mundi) — no
// depende de la ventana de días, mismo criterio que fetchGenderBreakdown/
// fetchIntentionsBreakdown de arriba ("¿quién está en la app hoy?"). Se pide
// solo cuando alguien hace clic, no para los ~165 países de una — por eso
// vive aparte de getAnalyticsOverview en vez de agregarse ahí.
export async function getCountryDetail(country: string): Promise<CountryDetail> {
  const where = { user: { role: "USER" as const, isNpc: false }, country };
  const [totalProfiles, genderRows, profiles] = await Promise.all([
    prisma.profile.count({ where }),
    prisma.profile.groupBy({ by: ["gender"], where, _count: { _all: true } }),
    prisma.profile.findMany({ where, select: { intentions: true } }),
  ]);

  const intentionCounts = new Map<string, number>();
  for (const p of profiles) {
    for (const intention of p.intentions) {
      intentionCounts.set(intention, (intentionCounts.get(intention) ?? 0) + 1);
    }
  }

  return {
    country,
    totalProfiles,
    gender: genderRows
      .map((r) => ({ gender: r.gender, count: r._count._all }))
      .sort((a, b) => b.count - a.count),
    intentions: [...intentionCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([intention, count]) => ({ intention, count })),
  };
}

// Ver el comentario de `signupSources` en AnalyticsOverview: null (cuentas de
// antes de que existiera el campo) cuenta como "direct".
async function fetchSignupSourceBreakdown(windowStart: Date): Promise<{ source: string; count: number }[]> {
  const rows = await prisma.user.groupBy({
    by: ["signupSource"],
    where: { role: "USER", isNpc: false, createdAt: { gte: windowStart } },
    _count: { _all: true },
  });
  const counts = new Map<string, number>();
  for (const r of rows) {
    const source = r.signupSource ?? "direct";
    counts.set(source, (counts.get(source) ?? 0) + r._count._all);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([source, count]) => ({ source, count }));
}

// "Dónde se quedan las personas": de quienes se registraron en la ventana,
// cuatro grupos que se excluyen entre sí y suman el total, en orden del
// flujo real (crear cuenta -> fotos -> perfil -> Descubrir) —
//   - neverStarted: ni fotos ni perfil (se fue en algún punto entre nombre y
//     el paso de idiomas, antes de llegar a fotos).
//   - startedIncomplete: subió al menos una foto pero nunca mandó el
//     PUT /profile/me final (se fue en fotos/bio/preferencias).
//   - completedNoActivity: tiene perfil (terminó el flujo) pero nunca hizo
//     ni un swipe — pudo cerrar la app justo al entrar a Descubrir, o
//     Descubrir no tenía a nadie que mostrarle todavía.
//   - reachedDiscover: tiene perfil Y al menos un swipe — la señal real de
//     "le llegaron a mostrar personas para hacer match", pedida
//     explícitamente: un swipe solo existe si Descubrir ya le mostró a
//     alguien y esa persona interactuó.
// No se puede distinguir en cuál paso exacto se quedó dentro de cada grupo
// — ver el comentario en OnboardingPage.tsx: todo antes de fotos vive solo
// en memoria del navegador, nada se persiste hasta que se sube una foto.
export type FunnelStage = "neverStarted" | "startedIncomplete" | "completedNoActivity" | "reachedDiscover";

// Un solo lugar con el where de cada etapa — lo usan tanto el conteo
// (fetchSignupFunnel) como el detalle con nombres reales (getFunnelStageUsers,
// bajo demanda al hacer clic en una barra) para que nunca se desincronicen.
function funnelStageWhere(stage: FunnelStage, base: Prisma.UserWhereInput): Prisma.UserWhereInput {
  switch (stage) {
    case "neverStarted":
      return { ...base, profile: { is: null }, photos: { none: {} } };
    case "startedIncomplete":
      return { ...base, profile: { is: null }, photos: { some: {} } };
    case "completedNoActivity":
      return { ...base, profile: { isNot: null }, swipesSent: { none: {} } };
    case "reachedDiscover":
      return { ...base, profile: { isNot: null }, swipesSent: { some: {} } };
  }
}

async function fetchSignupFunnel(windowStart: Date): Promise<{
  total: number;
  neverStarted: number;
  startedIncomplete: number;
  completedNoActivity: number;
  reachedDiscover: number;
}> {
  const base = { role: "USER" as const, isNpc: false, createdAt: { gte: windowStart } };
  const [total, neverStarted, startedIncomplete, completedNoActivity, reachedDiscover] = await Promise.all([
    prisma.user.count({ where: base }),
    prisma.user.count({ where: funnelStageWhere("neverStarted", base) }),
    prisma.user.count({ where: funnelStageWhere("startedIncomplete", base) }),
    prisma.user.count({ where: funnelStageWhere("completedNoActivity", base) }),
    prisma.user.count({ where: funnelStageWhere("reachedDiscover", base) }),
  ]);
  return { total, neverStarted, startedIncomplete, completedNoActivity, reachedDiscover };
}

export interface FunnelStageUser {
  id: string;
  email: string;
  name: string | null;
  createdAt: Date;
}

const FUNNEL_STAGE_USERS_LIMIT = 200;

// Detalle bajo demanda (clic en una barra del embudo) — quiénes son
// exactamente las personas de esa etapa, para poder rastrearlas (revisar su
// ficha, o contactarlas). Acotado a 200 para no traer de más si la ventana
// es grande; más recientes primero, que es lo más accionable.
export async function getFunnelStageUsers(stage: FunnelStage, windowStart: Date): Promise<FunnelStageUser[]> {
  const base = { role: "USER" as const, isNpc: false, createdAt: { gte: windowStart } };
  const users = await prisma.user.findMany({
    where: funnelStageWhere(stage, base),
    orderBy: { createdAt: "desc" },
    take: FUNNEL_STAGE_USERS_LIMIT,
    select: { id: true, email: true, createdAt: true, profile: { select: { name: true } } },
  });
  return users.map((u) => ({ id: u.id, email: u.email, name: u.profile?.name ?? null, createdAt: u.createdAt }));
}

// Mismas cuatro señales que fetchActivityTimestamps/fetchActiveUserCount,
// pero acá importa DE DÓNDE es la gente, no CUÁNTAS personas distintas hay —
// cada fila de actividad suma un punto al país de quien la generó, así que
// alguien muy activo pesa más que alguien que entró una sola vez. Perfiles
// sin país (nunca llenaron ese campo) no cuentan para ningún país.
async function fetchCountryActivityBreakdown(windowStart: Date): Promise<{ country: string; count: number }[]> {
  const realUserFilter = { role: "USER" as const, isNpc: false };
  const [swipes, messages, questions, comments] = await Promise.all([
    prisma.swipe.findMany({
      where: { createdAt: { gte: windowStart }, fromUser: realUserFilter },
      select: { fromUser: { select: { profile: { select: { country: true } } } } },
    }),
    prisma.message.findMany({
      where: { createdAt: { gte: windowStart }, sender: realUserFilter },
      select: { sender: { select: { profile: { select: { country: true } } } } },
    }),
    prisma.communityQuestion.findMany({
      where: { createdAt: { gte: windowStart }, author: realUserFilter },
      select: { author: { select: { profile: { select: { country: true } } } } },
    }),
    prisma.communityComment.findMany({
      where: { createdAt: { gte: windowStart }, author: realUserFilter },
      select: { author: { select: { profile: { select: { country: true } } } } },
    }),
  ]);

  const counts = new Map<string, number>();
  const bump = (country: string | null | undefined) => {
    if (!country) return;
    counts.set(country, (counts.get(country) ?? 0) + 1);
  };
  for (const s of swipes) bump(s.fromUser.profile?.country);
  for (const m of messages) bump(m.sender.profile?.country);
  for (const q of questions) bump(q.author.profile?.country);
  for (const c of comments) bump(c.author.profile?.country);

  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([country, count]) => ({ country, count }));
}

// "De qué país es la gente que más habla con [el personaje destacado]" —
// se mide por volumen real de mensajes en la ventana seleccionada, no solo
// por cuántas personas alguna vez hicieron match: alguien que manda 200
// mensajes pesa más que alguien que mandó uno solo y desapareció.
async function fetchFeaturedNpcCountryBreakdown(
  windowStart: Date
): Promise<{ country: string; messageCount: number; userCount: number }[]> {
  const featuredNpcs = await prisma.npcProfile.findMany({
    where: { matchBehavior: "FEATURED_MATCH" },
    select: { userId: true },
  });
  const npcIds = new Set(featuredNpcs.map((n) => n.userId));
  if (npcIds.size === 0) return [];

  const matches = await prisma.match.findMany({
    where: { OR: [{ userAId: { in: [...npcIds] } }, { userBId: { in: [...npcIds] } }] },
    select: { id: true, userAId: true, userBId: true },
  });
  if (matches.length === 0) return [];

  const realUserIdByMatchId = new Map<string, string>();
  for (const m of matches) {
    realUserIdByMatchId.set(m.id, npcIds.has(m.userAId) ? m.userBId : m.userAId);
  }

  const [messageCounts, profiles] = await Promise.all([
    prisma.message.groupBy({
      by: ["matchId"],
      where: { matchId: { in: [...realUserIdByMatchId.keys()] }, createdAt: { gte: windowStart } },
      _count: { _all: true },
    }),
    prisma.profile.findMany({
      where: { userId: { in: [...new Set(realUserIdByMatchId.values())] } },
      select: { userId: true, country: true },
    }),
  ]);

  const countryByUserId = new Map(profiles.map((p) => [p.userId, p.country]));
  const messageCountByCountry = new Map<string, number>();
  const usersByCountry = new Map<string, Set<string>>();

  for (const row of messageCounts) {
    if (row._count._all === 0) continue;
    const realUserId = realUserIdByMatchId.get(row.matchId);
    const country = realUserId ? countryByUserId.get(realUserId) : null;
    if (!realUserId || !country) continue;

    messageCountByCountry.set(country, (messageCountByCountry.get(country) ?? 0) + row._count._all);
    const set = usersByCountry.get(country) ?? new Set<string>();
    set.add(realUserId);
    usersByCountry.set(country, set);
  }

  return [...messageCountByCountry.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([country, messageCount]) => ({ country, messageCount, userCount: usersByCountry.get(country)?.size ?? 0 }));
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
    genderBreakdown,
    countryActivity,
    featuredNpcByCountry,
    intentionsBreakdown,
    funnel,
    signupSources,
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
    fetchGenderBreakdown(),
    fetchCountryActivityBreakdown(windowStart),
    fetchFeaturedNpcCountryBreakdown(windowStart),
    fetchIntentionsBreakdown(),
    fetchSignupFunnel(windowStart),
    fetchSignupSourceBreakdown(windowStart),
  ]);

  const likeRows = swipeRows.filter((s) => s.action === "LIKE");
  const passRows = swipeRows.filter((s) => s.action === "PASS");
  // bucketByDay ya devuelve las mismas fechas (sin huecos) para los dos, así
  // que unir por índice alcanza — ya no hace falta juntar sets de llaves.
  const swipesByDayLikes = bucketByDay(likeRows.map((r) => r.createdAt), windowStart, now);
  const swipesByDayPasses = bucketByDay(passRows.map((r) => r.createdAt), windowStart, now);

  const [d1, d7, d30] = await Promise.all([computeRetention(1, now), computeRetention(7, now), computeRetention(30, now)]);

  return {
    windowDays,
    signups: {
      total: signupTimestamps.length,
      byDay: bucketByDay(signupTimestamps.map((u) => u.createdAt), windowStart, now),
    },
    onboarding: {
      completedProfiles,
      totalRegistered,
      rate: totalRegistered > 0 ? completedProfiles / totalRegistered : null,
    },
    swipes: {
      total: swipeRows.length,
      likes: likeRows.length,
      passes: passRows.length,
      byDay: swipesByDayLikes.map((row, i) => ({
        date: row.date,
        likes: row.count,
        passes: swipesByDayPasses[i].count,
      })),
    },
    matches: {
      total: matchTimestamps.length,
      byDay: bucketByDay(matchTimestamps.map((m) => m.createdAt), windowStart, now),
    },
    messages: {
      total: messageRows.length,
      byDay: bucketByDay(messageRows.map((m) => m.createdAt), windowStart, now),
    },
    activeUsers: { dau: dauActivity, wau: wauActivity, mau: mauActivity },
    retention: { d1, d7, d30 },
    community: { questions: communityQuestionCount, comments: communityCommentCount, likes: communityLikeCount },
    demographics: { gender: genderBreakdown, countryActivity, intentions: intentionsBreakdown },
    featuredNpcByCountry,
    funnel,
    signupSources,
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
