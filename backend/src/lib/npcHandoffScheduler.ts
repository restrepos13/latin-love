import { prisma } from "./prisma";
import { getStringSetting } from "./settings";
import { isRetryable } from "./httpRetry";
import { reportError } from "./reportError";
import { buildHandoffContract, deliverHandoffContract, type HandoffDeliveryError } from "./npcHandoff";

// Sara puede responder esto (con un header Retry-After) cuando dos
// reintentos simultáneos llegan mientras todavía está terminando de crear la
// conversación del handoff anterior — un "todavía no", no un fallo. No se
// suma al isRetryable() compartido con campaignSender.ts a propósito: ese
// helper es genérico entre proveedores externos distintos, y un 409 de un
// proveedor de campañas puede significar algo terminal (ej. "ya se mandó").
// Esto es específico de la semántica que Sara define para su propio webhook.
const HANDOFF_IN_PROGRESS_STATUS = 409;

export function isHandoffRetryable(err: unknown): boolean {
  if (isRetryable(err)) return true;
  const statusCode = (err as { statusCode?: unknown } | null)?.statusCode;
  return statusCode === HANDOFF_IN_PROGRESS_STATUS;
}

/**
 * Manda los traspasos encolados (ver npcHandoff.ts) al sistema externo.
 *
 * Mismo esqueleto que npcReplyScheduler.ts (timer único por proceso,
 * setTimeout recursivo, reclamo atómico con FOR UPDATE SKIP LOCKED,
 * recuperación de filas atascadas), pero con la filosofía de reintento de
 * campaignSender.ts: esto es un evento de negocio único e importante, no una
 * respuesta conversacional barata — no se descarta tras N intentos, se
 * reintenta indefinidamente ante un error transitorio y un fallo terminal
 * queda visible (FAILED) para reintento manual desde el panel de admin.
 *
 * Mientras no haya URL configurada (el endpoint del otro sistema todavía no
 * existe), el tick no reclama ninguna fila — quedan en PENDING sin gastar
 * intentos. El día que se pegue la URL en Configuración, el siguiente tick
 * manda todo lo acumulado sin que haga falta tocar código ni redesplegar.
 */
const TICK_MS = 10_000;
const STUCK_THRESHOLD_MS = 5 * 60 * 1000;
const BATCH_SIZE = 10;

let timer: NodeJS.Timeout | null = null;
let shuttingDown = false;

interface ClaimedRow {
  id: string;
  externalId: string;
  npcUserId: string;
  realUserId: string;
  payload: unknown;
  attempts: number;
  createdAt: Date;
}

async function claimBatch(): Promise<ClaimedRow[]> {
  return prisma.$queryRaw<ClaimedRow[]>`
    UPDATE "NpcHandoff"
    SET status = 'SENDING', "claimedAt" = now()
    WHERE id IN (
      SELECT id FROM "NpcHandoff"
      WHERE status = 'PENDING'
        AND ("nextAttemptAt" IS NULL OR "nextAttemptAt" <= now())
      ORDER BY "createdAt"
      LIMIT ${BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, "externalId", "npcUserId", "realUserId", payload, attempts, "createdAt"
  `;
}

async function reclaimStuck(): Promise<void> {
  await prisma.npcHandoff.updateMany({
    where: { status: "SENDING", claimedAt: { lt: new Date(Date.now() - STUCK_THRESHOLD_MS) } },
    data: { status: "PENDING", claimedAt: null },
  });
}

async function processRow(url: string, row: ClaimedRow): Promise<void> {
  try {
    const contract = buildHandoffContract(row);
    const { conversationCode } = await deliverHandoffContract(url, contract);
    await prisma.npcHandoff.update({
      where: { id: row.id },
      data: { status: "SENT", sentAt: new Date(), saraConversationCode: conversationCode },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (isHandoffRetryable(err)) {
      // Sin tope de intentos: un 429/5xx/409 persistente simplemente se
      // reintenta — este es un traspaso único e importante, no vale la pena
      // descartarlo por una falla temporal del otro lado. Si Sara mandó
      // Retry-After, se respeta esa espera puntual en vez de solo confiar en
      // el próximo tick (10s) — un Retry-After más largo que eso ahora sí se
      // cumple de verdad.
      const retryAfterMs = (err as HandoffDeliveryError | null)?.retryAfterMs;
      await prisma.npcHandoff
        .update({
          where: { id: row.id },
          data: {
            status: "PENDING",
            claimedAt: null,
            attempts: row.attempts + 1,
            nextAttemptAt: retryAfterMs ? new Date(Date.now() + retryAfterMs) : null,
          },
        })
        .catch(() => undefined);
    } else {
      reportError(err, { source: "npcHandoffScheduler.send", userId: row.realUserId });
      await prisma.npcHandoff
        .update({ where: { id: row.id }, data: { status: "FAILED", error: message, attempts: row.attempts + 1 } })
        .catch(() => undefined);
    }
  }
}

async function tick(): Promise<void> {
  if (shuttingDown) return;
  try {
    await reclaimStuck();

    const url = await getStringSetting("handoff_endpoint_url");
    if (!url) return; // Nada configurado todavía: las filas se quedan en PENDING tal cual.

    const rows = await claimBatch();
    // En secuencia, no en paralelo: no hay ninguna prisa (es un evento raro,
    // no una respuesta de chat que alguien está esperando ver), y así un
    // pico de traspasos nunca satura al sistema externo de una sola vez.
    for (const row of rows) {
      if (shuttingDown) break;
      await processRow(url, row);
    }
  } catch (err) {
    reportError(err, { source: "npcHandoffScheduler.tick" });
  } finally {
    if (!shuttingDown) timer = setTimeout(() => void tick(), TICK_MS);
  }
}

export function startNpcHandoffScheduler(): void {
  if (timer) return;
  shuttingDown = false;
  timer = setTimeout(() => void tick(), TICK_MS);
}

export function stopNpcHandoffScheduler(): void {
  shuttingDown = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
