import { createHash } from "crypto";
import { prisma } from "./prisma";

/**
 * Registra un error de fondo en ErrorLog, la misma tabla que alimenta la
 * pantalla de Errores del panel.
 *
 * Existe porque hasta ahora solo los errores de peticiones HTTP llegaban ahí
 * (middleware/errorHandler.ts). Todo lo que corre fuera de una petición —los
 * tres schedulers, los handlers de socket, las tareas fire-and-forget— hacía
 * únicamente console.error, así que sus fallos solo existían en el log de pm2:
 * nadie los veía salvo que alguien entrara al servidor a buscarlos. Justamente
 * la clase de error que más importa, porque nadie está mirando cuando ocurre.
 *
 * Nunca lanza ni bloquea: es fire-and-forget con su propio catch, igual que el
 * de HTTP. Un problema al registrar un error no puede convertirse en un segundo
 * error.
 */

// Misma idea que en errorHandler.ts: la clave no es el texto crudo (sin tope de
// tamaño, y dos bugs distintos comparten mensajes genéricos), sino el origen más
// el primer frame real del stack.
function computeFingerprint(source: string, err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const stackLine = err instanceof Error ? err.stack?.split("\n")[1]?.trim() : undefined;
  return createHash("sha256").update(`bg ${source} ${stackLine ?? message}`).digest("hex");
}

export interface ReportErrorContext {
  /** De dónde viene, ej. "npcReplyScheduler" o "socket:message:send". */
  source: string;
  /** Usuario afectado, si se conoce — ayuda a reproducir. */
  userId?: string | null;
}

export function reportError(err: unknown, context: ReportErrorContext): void {
  // Se sigue escribiendo a consola: durante un incidente, el log de pm2 en vivo
  // es más rápido de leer que el panel.
  console.error(`[${context.source}]`, err);

  const fingerprint = computeFingerprint(context.source, err);

  void prisma.errorLog
    .upsert({
      where: { fingerprint },
      create: {
        fingerprint,
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? (err.stack ?? null) : null,
        // El campo se llama "path" por su origen HTTP; para un error de fondo
        // se guarda acá el origen, que es el equivalente útil en el panel.
        path: context.source,
        method: "BACKGROUND",
        userId: context.userId ?? null,
      },
      // Si estaba marcado resuelto y vuelve a pasar, no estaba resuelto.
      update: { occurrenceCount: { increment: 1 }, lastSeenAt: new Date(), status: "OPEN" },
    })
    .catch(() => undefined);
}
