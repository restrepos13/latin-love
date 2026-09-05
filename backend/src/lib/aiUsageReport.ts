import { prisma } from "./prisma";
import { hasPricingFor } from "./aiPricing";

// Mismo huso horario que el resto del panel de Gasto de IA (Colombia,
// UTC-5 todo el año, sin horario de verano) — sin este ajuste, una llamada
// hecha en la noche local aparecía bajo el día/semana/mes siguiente por
// venir `createdAt` en UTC.
const TZ_OFFSET_MS = -5 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

function localDate(date: Date): Date {
  return new Date(date.getTime() + TZ_OFFSET_MS);
}

export function dayKey(date: Date): string {
  return localDate(date).toISOString().slice(0, 10);
}

// Semana ISO 8601 (lunes a domingo, la semana 1 es la que contiene el
// primer jueves del año) — algoritmo estándar vía "el jueves de esta
// semana ya sabe a qué año-semana ISO pertenece".
export function isoWeekKey(date: Date): string {
  const d = localDate(date);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (utc.getUTCDay() + 6) % 7; // lunes=0 ... domingo=6
  utc.setUTCDate(utc.getUTCDate() - dayNum + 3); // jueves de esta semana
  const firstThursday = new Date(Date.UTC(utc.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const weekNum = 1 + Math.round((utc.getTime() - firstThursday.getTime()) / (7 * DAY_MS));
  return `${utc.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}

export function monthKey(date: Date): string {
  const d = localDate(date);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function semesterKey(date: Date): string {
  const d = localDate(date);
  return `${d.getUTCFullYear()}-S${d.getUTCMonth() < 6 ? 1 : 2}`;
}

export function yearKey(date: Date): string {
  return String(localDate(date).getUTCFullYear());
}

export type UsagePeriod = "day" | "week" | "month" | "semester" | "year";

const PERIOD_KEY_FNS: Record<UsagePeriod, (date: Date) => string> = {
  day: dayKey,
  week: isoWeekKey,
  month: monthKey,
  semester: semesterKey,
  year: yearKey,
};

export interface UsageLogRow {
  feature: string;
  model: string;
  estimatedCostUsd: number;
  createdAt: Date;
}

export interface UsagePeriodPoint {
  period: string;
  costUsd: number;
  calls: number;
}

// Agrupa por calendario, no por ventana móvil — a diferencia de bucketByDay
// en analytics.ts, acá no se rellenan huecos: con una app tan joven, forzar
// todos los años/semestres desde el año 1 (o incluso todos los meses vacíos)
// sería puro ruido. Cada punto que aparece es un período con actividad real.
export function bucketByPeriod(logs: UsageLogRow[], period: UsagePeriod): UsagePeriodPoint[] {
  const keyFn = PERIOD_KEY_FNS[period];
  const map = new Map<string, { costUsd: number; calls: number }>();
  for (const log of logs) {
    const key = keyFn(log.createdAt);
    const bucket = map.get(key) ?? { costUsd: 0, calls: 0 };
    bucket.costUsd += log.estimatedCostUsd;
    bucket.calls += 1;
    map.set(key, bucket);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, stats]) => ({ period, ...stats }));
}

// El día sí se rellena (últimos 30 días, con ceros donde no hubo nada) —
// mismo criterio que analytics.ts: sin esto, poca actividad reciente se ve
// como un par de barras sueltas sin contexto de tiempo.
const DAILY_WINDOW_DAYS = 30;

function fillDailyGaps(points: UsagePeriodPoint[]): UsagePeriodPoint[] {
  const byKey = new Map(points.map((p) => [p.period, p]));
  const result: UsagePeriodPoint[] = [];
  const now = localDate(new Date());
  for (let i = DAILY_WINDOW_DAYS - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * DAY_MS);
    const key = d.toISOString().slice(0, 10);
    result.push(byKey.get(key) ?? { period: key, costUsd: 0, calls: 0 });
  }
  return result;
}

export interface AiUsageOverview {
  totalCostUsd: number;
  totalCalls: number;
  // Llamadas cuyo modelo no tiene precio cargado en aiPricing.ts — su costo
  // ya está incluido como $0 en totalCostUsd/estimatedCostUsd, así que este
  // número es la señal de que el total real es más alto de lo que se ve.
  unpricedCalls: number;
  byFeature: { feature: string; costUsd: number; calls: number }[];
  byModel: { model: string; costUsd: number; calls: number; hasPricing: boolean }[];
  byDay: UsagePeriodPoint[];
  byWeek: UsagePeriodPoint[];
  byMonth: UsagePeriodPoint[];
  bySemester: UsagePeriodPoint[];
  byYear: UsagePeriodPoint[];
  recent: {
    id: string;
    feature: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    createdAt: Date;
  }[];
}

export async function getAiUsageOverview(): Promise<AiUsageOverview> {
  const [logs, recent] = await Promise.all([
    prisma.aiUsageLog.findMany({
      select: { feature: true, model: true, inputTokens: true, outputTokens: true, estimatedCostUsd: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      // Techo de seguridad — sin esto, mucho tiempo de uso muy alto de IA se
      // carga entero en memoria en cada visita al panel. Todo el historial
      // (no solo 30 días) porque ahora el panel también mapea por semestre/
      // año, no solo por día.
      take: 200_000,
    }),
    prisma.aiUsageLog.findMany({
      select: {
        id: true,
        feature: true,
        model: true,
        inputTokens: true,
        outputTokens: true,
        estimatedCostUsd: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const totalCostUsd = logs.reduce((sum, log) => sum + log.estimatedCostUsd, 0);
  const totalCalls = logs.length;
  // "Sin precio" de verdad significa las dos cosas a la vez: el modelo no
  // está en aiPricing.ts Y el costo que quedó guardado es literalmente $0.
  // No alcanza con "no está en la tabla" — la generación de imágenes
  // (imageGeneration.ts) guarda su propio costo fijo por fuera de esa tabla
  // a propósito (ver COST_PER_IMAGE_USD), así que un modelo puede no tener
  // fila en PRICING y aun así tener un costo real y correcto.
  const unpricedCalls = logs.filter((log) => !hasPricingFor(log.model) && log.estimatedCostUsd === 0).length;

  const byFeatureMap = new Map<string, { costUsd: number; calls: number }>();
  const byModelMap = new Map<string, { costUsd: number; calls: number }>();
  for (const log of logs) {
    const feature = byFeatureMap.get(log.feature) ?? { costUsd: 0, calls: 0 };
    feature.costUsd += log.estimatedCostUsd;
    feature.calls += 1;
    byFeatureMap.set(log.feature, feature);

    const model = byModelMap.get(log.model) ?? { costUsd: 0, calls: 0 };
    model.costUsd += log.estimatedCostUsd;
    model.calls += 1;
    byModelMap.set(log.model, model);
  }

  return {
    totalCostUsd,
    totalCalls,
    unpricedCalls,
    byFeature: [...byFeatureMap.entries()]
      .map(([feature, stats]) => ({ feature, ...stats }))
      .sort((a, b) => b.costUsd - a.costUsd),
    byModel: [...byModelMap.entries()]
      // Igual criterio que unpricedCalls arriba: "con precio" si está en la
      // tabla O si ya acumuló costo real por otra vía (imágenes).
      .map(([model, stats]) => ({ model, ...stats, hasPricing: hasPricingFor(model) || stats.costUsd > 0 }))
      .sort((a, b) => b.costUsd - a.costUsd),
    byDay: fillDailyGaps(bucketByPeriod(logs, "day")),
    byWeek: bucketByPeriod(logs, "week"),
    byMonth: bucketByPeriod(logs, "month"),
    bySemester: bucketByPeriod(logs, "semester"),
    byYear: bucketByPeriod(logs, "year"),
    recent,
  };
}
