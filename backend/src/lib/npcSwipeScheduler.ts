import { prisma } from "./prisma";
import { notifyMatchActivated } from "../modules/discovery/matchEvents";
import { scheduleNpcReplyIfApplicable } from "../modules/npc/npc.service";
import { createNotification } from "../modules/notifications/notifications.service";
import { reportError } from "./reportError";
import { sendFirstMatchEmail } from "./mailer";
import { env } from "../config/env";

// Mismo patrón que campaignSender.ts (Postgres, sin cola/Redis) — timer único
// por proceso, setTimeout recursivo (nunca setInterval): el siguiente tick
// solo se agenda cuando el anterior terminó de verdad. A diferencia de
// CampaignRecipient (cuya disponibilidad depende de que el Campaign padre
// esté SENDING), acá cada fila tiene su propio "dueAt" independiente, porque
// cada like de un bot tiene su propio delay aleatorio.
const TICK_MS = 15_000;
const STUCK_THRESHOLD_MS = 5 * 60 * 1000;
const BATCH_SIZE = 50;

let timer: NodeJS.Timeout | null = null;
let shuttingDown = false;

interface ClaimedRow {
  id: string;
  npcUserId: string;
  realUserId: string;
  action: "LIKE" | "PASS" | "NOTIFY_REGRET";
}

// Reclamo atómico — igual que claimBatch en campaignSender.ts: Prisma no
// puede expresar UPDATE con LIMIT, y sin FOR UPDATE SKIP LOCKED hay una
// ventana de carrera real entre ticks.
async function claimBatch(): Promise<ClaimedRow[]> {
  return prisma.$queryRaw<ClaimedRow[]>`
    UPDATE "NpcSwipeQueue"
    SET status = 'CLAIMED', "claimedAt" = now()
    WHERE id IN (
      SELECT id FROM "NpcSwipeQueue"
      WHERE status = 'PENDING' AND "dueAt" <= now()
      ORDER BY id
      LIMIT ${BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, "npcUserId", "realUserId", action
  `;
}

// Una fila que quedó en CLAIMED por más de unos minutos es señal de un crash
// a mitad de tick — se recupera de vuelta a PENDING en vez de quedar en
// limbo para siempre (mismo motivo que reclaimStuck en campaignSender.ts).
async function reclaimStuck(): Promise<void> {
  await prisma.npcSwipeQueue.updateMany({
    where: { status: "CLAIMED", claimedAt: { lt: new Date(Date.now() - STUCK_THRESHOLD_MS) } },
    data: { status: "PENDING", claimedAt: null },
  });
}

async function resolveRow(row: ClaimedRow): Promise<void> {
  // No es un swipe del NPC — el PASS real de la persona ya se guardó al
  // instante en swipes.router.ts. Esto solo entrega el aviso retroactivo,
  // así que sale antes de tocar la tabla Swipe (crear una fila NPC→persona
  // acá inventaría una interacción que nunca pasó).
  if (row.action === "NOTIFY_REGRET") {
    const npcProfile = await prisma.profile.findUnique({ where: { userId: row.npcUserId }, select: { name: true } });
    void createNotification({
      userId: row.realUserId,
      type: "MISSED_LIKE",
      template: {
        key: "missedLike",
        variant: npcProfile?.name ? "npc" : "npcGeneric",
        params: npcProfile?.name ? { name: npcProfile.name } : {},
      },
      linkPath: `/discover/${row.npcUserId}`,
    });
    await prisma.npcSwipeQueue.delete({ where: { id: row.id } }).catch(() => {});
    return;
  }

  await prisma.swipe.upsert({
    where: { fromUserId_toUserId: { fromUserId: row.npcUserId, toUserId: row.realUserId } },
    create: { fromUserId: row.npcUserId, toUserId: row.realUserId, action: row.action },
    update: { action: row.action },
  });

  if (row.action === "LIKE") {
    const [userAId, userBId] = [row.npcUserId, row.realUserId].sort();

    // Mismo chequeo que en swipes.router.ts: evita duplicar el aviso si el
    // match ya estaba ACTIVE por alguna otra vía.
    const existingMatch = await prisma.match.findUnique({ where: { userAId_userBId: { userAId, userBId } } });
    const wasAlreadyActive = existingMatch?.status === "ACTIVE";

    const match = await prisma.match.upsert({
      where: { userAId_userBId: { userAId, userBId } },
      create: { userAId, userBId },
      update: { status: "ACTIVE" },
    });

    if (!wasAlreadyActive) {
      await notifyMatchActivated(match);

      // El personaje abre la conversación en vez de esperar sentado. Antes toda
      // la iniciativa era del usuario —el único disparador era su mensaje—, que
      // es justo lo que se siente cuando del otro lado no hay nadie. El saludo
      // se encola con el mismo retardo que cualquier respuesta, así que no llega
      // en el mismo segundo del match.
      await scheduleNpcReplyIfApplicable(match, row.npcUserId, "OPENER");

      // Correo de "primer match" — deliberadamente genérico (ver firstMatchEmail
      // en emailTemplates.ts, no revela que del otro lado hay un personaje).
      // Nunca deja que una falla de envío tumbe la fila: el match y el saludo
      // ya se entregaron, perder el correo no debe reencolar todo esto para
      // reintento (el próximo tick vería wasAlreadyActive=true y no lo reintentaría).
      const [npcProfile, realUser] = await Promise.all([
        prisma.profile.findUnique({ where: { userId: row.npcUserId }, select: { name: true } }),
        prisma.user.findUnique({ where: { id: row.realUserId }, select: { email: true } }),
      ]);
      if (npcProfile?.name && realUser?.email) {
        const chatUrl = `${env.FRONTEND_URL}/matches/${match.id}`;
        await sendFirstMatchEmail(realUser.email, npcProfile.name, chatUrl).catch((err) => {
          console.error("sendFirstMatchEmail failed", err);
        });
      }
    }
  }

  // La fila ya cumplió su propósito — no hace falta guardar histórico, a
  // diferencia de CampaignRecipient, que sí lo necesita para reportes.
  await prisma.npcSwipeQueue.delete({ where: { id: row.id } }).catch(() => {});
}

async function runTick(): Promise<void> {
  await reclaimStuck();

  const batch = await claimBatch();
  for (const row of batch) {
    if (shuttingDown) break;
    try {
      await resolveRow(row);
    } catch (err) {
      // Que falle una fila no debe abortar el resto del batch — vuelve a
      // PENDING para reintentar en el próximo tick en vez de perderse.
      reportError(err, { source: "npcSwipeScheduler.resolveRow", userId: row.realUserId });
      await prisma.npcSwipeQueue
        .update({ where: { id: row.id }, data: { status: "PENDING", claimedAt: null } })
        .catch(() => {});
    }
  }
}

async function scheduleNext(): Promise<void> {
  if (shuttingDown) return;
  try {
    await runTick();
  } catch (err) {
    reportError(err, { source: "npcSwipeScheduler.tick" });
  }
  if (!shuttingDown) {
    timer = setTimeout(() => void scheduleNext(), TICK_MS);
  }
}

export function startNpcSwipeScheduler(): void {
  if (timer) return;
  timer = setTimeout(() => void scheduleNext(), TICK_MS);
}

// No deja que arranque un tick nuevo antes de que el proceso termine de
// cerrar — sin esto, un tick podría dispararse después de que Prisma se
// desconecte durante el shutdown.
export function stopNpcSwipeScheduler(): void {
  shuttingDown = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
