import { prisma } from "./prisma";
import { bedrockEnabled } from "../config/env";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_ERROR_LIMIT = 20;

// Junta una foto barata del estado del sistema para dársela como contexto real
// al asistente de diagnóstico — sin esto, Claude solo podría inventar
// respuestas genéricas en vez de hablar de lo que de verdad está pasando.
export async function gatherSystemAuditContext(): Promise<string> {
  const since24h = new Date(Date.now() - DAY_MS);

  const [
    recentErrors,
    errorCount24h,
    pendingReports,
    suspendedUsers,
    activeNpcs,
    inactiveNpcs,
    signups24h,
    totalUsers,
  ] = await Promise.all([
    prisma.errorLog.findMany({
      orderBy: { createdAt: "desc" },
      take: RECENT_ERROR_LIMIT,
      select: { message: true, path: true, method: true, createdAt: true },
    }),
    prisma.errorLog.count({ where: { createdAt: { gte: since24h } } }),
    prisma.report.count({ where: { status: "PENDING" } }),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.user.count({ where: { isNpc: true, npcProfile: { active: true } } }),
    prisma.user.count({ where: { isNpc: true, npcProfile: { active: false } } }),
    prisma.user.count({ where: { createdAt: { gte: since24h } } }),
    prisma.user.count({ where: { isNpc: false } }),
  ]);

  const errorsByPath = new Map<string, number>();
  for (const error of recentErrors) {
    const key = `${error.method ?? "?"} ${error.path ?? "?"}`;
    errorsByPath.set(key, (errorsByPath.get(key) ?? 0) + 1);
  }

  const lines = [
    `Bedrock configurado: ${bedrockEnabled ? "sí" : "no"}`,
    `Usuarios reales totales: ${totalUsers}`,
    `Altas en las últimas 24h: ${signups24h}`,
    `Cuentas suspendidas: ${suspendedUsers}`,
    `Reportes pendientes de revisión: ${pendingReports}`,
    `Personajes IA activos: ${activeNpcs} · inactivos: ${inactiveNpcs}`,
    `Errores 500 en las últimas 24h: ${errorCount24h}`,
    `Últimos ${recentErrors.length} errores registrados (más reciente primero):`,
  ];

  if (recentErrors.length === 0) {
    lines.push("(ninguno)");
  } else {
    for (const error of recentErrors) {
      lines.push(`- [${error.createdAt.toISOString()}] ${error.method ?? "?"} ${error.path ?? "?"} — ${error.message}`);
    }
    lines.push("Rutas con más errores recientes:");
    for (const [path, count] of [...errorsByPath.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)) {
      lines.push(`- ${path}: ${count}`);
    }
  }

  return lines.join("\n");
}
