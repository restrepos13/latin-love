import type { Server as SocketIOServer } from "socket.io";
import { prisma } from "./prisma";
import { deliverNpcReply } from "../modules/npc/npc.service";
import { reportError } from "./reportError";

/**
 * Entrega las respuestas del personaje cuando vence su hora.
 *
 * Mismo patrón probado de npcSwipeScheduler: timer único por proceso,
 * setTimeout recursivo (nunca setInterval, para que el siguiente tick solo se
 * agende cuando el anterior terminó de verdad), reclamo atómico con FOR UPDATE
 * SKIP LOCKED y recuperación de filas atascadas.
 *
 * Existe porque antes esto era un setTimeout en memoria: cada despliegue perdía
 * en silencio las respuestas pendientes y dejaba conversaciones donde la
 * persona escribió y el personaje nunca contestó.
 */
const TICK_MS = 5_000;
const STUCK_THRESHOLD_MS = 5 * 60 * 1000;
// Bajo a propósito: cada fila hace una llamada a Bedrock y duerme entre
// fragmentos, así que un lote grande alargaría el tick sin ganar nada.
const BATCH_SIZE = 5;
// Tras esto se descarta la fila. Sin tope, una conversación que siempre falla
// se reintentaría para siempre gastando dinero en cada vuelta.
const MAX_ATTEMPTS = 3;

let timer: NodeJS.Timeout | null = null;
let shuttingDown = false;

interface ClaimedRow {
  id: string;
  matchId: string;
  npcUserId: string;
  realUserId: string;
  kind: "REPLY" | "OPENER";
  attempts: number;
}

// Prisma no sabe expresar UPDATE con LIMIT, y sin FOR UPDATE SKIP LOCKED hay
// una carrera real entre ticks (y entre procesos, si algún día hay más de uno).
async function claimBatch(): Promise<ClaimedRow[]> {
  return prisma.$queryRaw<ClaimedRow[]>`
    UPDATE "NpcReplyQueue"
    SET status = 'CLAIMED', "claimedAt" = now()
    WHERE id IN (
      SELECT id FROM "NpcReplyQueue"
      WHERE status = 'PENDING' AND "dueAt" <= now()
      ORDER BY "dueAt"
      LIMIT ${BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, "matchId", "npcUserId", "realUserId", kind, attempts
  `;
}

// Una fila en CLAIMED por más de unos minutos es señal de un crash a mitad de
// entrega — vuelve a PENDING en vez de quedarse en limbo para siempre.
async function reclaimStuck(): Promise<void> {
  await prisma.npcReplyQueue.updateMany({
    where: { status: "CLAIMED", claimedAt: { lt: new Date(Date.now() - STUCK_THRESHOLD_MS) } },
    data: { status: "PENDING", claimedAt: null },
  });
}

async function processRow(io: SocketIOServer, row: ClaimedRow): Promise<void> {
  try {
    await deliverNpcReply(io, {
      matchId: row.matchId,
      npcUserId: row.npcUserId,
      realUserId: row.realUserId,
      kind: row.kind,
    });
    // Entregada: la fila desaparece. Un nuevo mensaje de la persona creará otra.
    await prisma.npcReplyQueue.delete({ where: { id: row.id } }).catch(() => undefined);
  } catch (err) {
    reportError(err, { source: "npcReplyScheduler.deliver", userId: row.realUserId });

    const attempts = row.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await prisma.npcReplyQueue.delete({ where: { id: row.id } }).catch(() => undefined);
      return;
    }
    // Se reintenta en el siguiente tick, no de inmediato: si Bedrock está
    // caído, machacarlo no ayuda.
    await prisma.npcReplyQueue
      .update({
        where: { id: row.id },
        data: { status: "PENDING", claimedAt: null, attempts, dueAt: new Date(Date.now() + 30_000) },
      })
      .catch(() => undefined);
  }
}

async function tick(io: SocketIOServer): Promise<void> {
  if (shuttingDown) return;
  try {
    await reclaimStuck();
    const rows = await claimBatch();
    // En secuencia, no en paralelo: cada fila duerme entre fragmentos y llama a
    // Bedrock, y lanzarlas todas a la vez multiplicaría el gasto instantáneo.
    for (const row of rows) {
      if (shuttingDown) break;
      await processRow(io, row);
    }
  } catch (err) {
    reportError(err, { source: "npcReplyScheduler.tick" });
  } finally {
    if (!shuttingDown) timer = setTimeout(() => void tick(io), TICK_MS);
  }
}

export function startNpcReplyScheduler(io: SocketIOServer): void {
  if (timer) return;
  shuttingDown = false;
  timer = setTimeout(() => void tick(io), TICK_MS);
}

export function stopNpcReplyScheduler(): void {
  shuttingDown = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
