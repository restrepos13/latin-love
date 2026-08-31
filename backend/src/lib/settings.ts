import { prisma } from "./prisma";
import { SETTINGS, SETTINGS_BY_KEY } from "./settingsCatalog";

/**
 * Lectura de la configuración en caliente.
 *
 * Se cachea en memoria porque estos valores se consultan en caminos calientes
 * (cada mensaje de chat pregunta si la IA está encendida): ir a la base de
 * datos cada vez añadiría una consulta por mensaje para un dato que cambia una
 * vez al mes.
 *
 * El TTL corto es a propósito. Con varios procesos, invalidar la caché al
 * guardar solo limpia la del proceso que atendió la petición; los demás
 * seguirían con el valor viejo indefinidamente. Con TTL, el peor caso es que un
 * interruptor de emergencia tarde unos segundos en propagarse a todos — que es
 * justo lo aceptable para un ajuste que se cambia a mano.
 */
const CACHE_TTL_MS = 15_000;

let cache: Map<string, string> | null = null;
let cacheExpiresAt = 0;

async function loadSettings(): Promise<Map<string, string>> {
  const now = Date.now();
  if (cache && now < cacheExpiresAt) return cache;

  try {
    const rows = await prisma.setting.findMany();
    cache = new Map(rows.map((row) => [row.key, row.value]));
    cacheExpiresAt = now + CACHE_TTL_MS;
    return cache;
  } catch (err) {
    // Nunca debe tumbar una petición: si la base falla, se sigue con los
    // valores por defecto (los de las variables de entorno), que es el
    // comportamiento que la app tenía antes de que existiera esta tabla.
    console.error("loadSettings failed, usando valores por defecto", err);
    return cache ?? new Map();
  }
}

/** Invalida la caché de ESTE proceso. Los demás caducan solos por TTL. */
export function invalidateSettingsCache(): void {
  cache = null;
  cacheExpiresAt = 0;
}

async function rawValue(key: string): Promise<string> {
  const definition = SETTINGS_BY_KEY.get(key);
  if (!definition) return "";
  const stored = (await loadSettings()).get(key);
  return stored ?? definition.defaultValue;
}

export async function getBooleanSetting(key: string): Promise<boolean> {
  return (await rawValue(key)) === "true";
}

export async function getStringSetting(key: string): Promise<string> {
  return rawValue(key);
}

export async function getNumberSetting(key: string): Promise<number> {
  const parsed = Number(await rawValue(key));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Catálogo completo con el valor efectivo de cada ajuste, para el panel. */
export async function getAllSettings(): Promise<
  { key: string; value: string; isDefault: boolean; updatedAt: Date | null; updatedBy: string | null }[]
> {
  const rows = await prisma.setting.findMany();
  const byKey = new Map(rows.map((row) => [row.key, row]));

  return SETTINGS.map((definition) => {
    const row = byKey.get(definition.key);
    return {
      key: definition.key,
      value: row?.value ?? definition.defaultValue,
      isDefault: !row,
      updatedAt: row?.updatedAt ?? null,
      updatedBy: row?.updatedBy ?? null,
    };
  });
}

export async function writeSetting(key: string, value: string, updatedBy: string | null): Promise<void> {
  await prisma.setting.upsert({
    where: { key },
    create: { key, value, updatedBy },
    update: { value, updatedBy },
  });
  invalidateSettingsCache();
}

/**
 * ¿Se superó el tope de gasto diario de IA? Un tope en 0 lo desactiva.
 *
 * Cuenta desde el inicio del día en hora de Colombia, no en UTC: si contara en
 * UTC, el tope se reiniciaría a las 7 de la tarde hora local, en plena hora
 * pico, que es justo cuando no quieres que se reinicie.
 */
export async function isAiBudgetExceeded(): Promise<boolean> {
  const limit = await getNumberSetting("ai_daily_budget_usd");
  if (limit <= 0) return false;

  const OFFSET_MS = 5 * 60 * 60 * 1000; // UTC-5, Colombia no tiene horario de verano
  const localNow = new Date(Date.now() - OFFSET_MS);
  const startOfLocalDay = new Date(
    Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate())
  );
  const since = new Date(startOfLocalDay.getTime() + OFFSET_MS);

  const result = await prisma.aiUsageLog.aggregate({
    _sum: { estimatedCostUsd: true },
    where: { createdAt: { gte: since } },
  });

  return (result._sum.estimatedCostUsd ?? 0) >= limit;
}
