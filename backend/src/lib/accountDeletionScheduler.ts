import { prisma } from "./prisma";
import { reportError } from "./reportError";
import { deletePhotoFile } from "../modules/profile/storage";

/**
 * Borrado definitivo de cuentas marcadas para eliminar (ver
 * POST /admin/users/:id/delete-account) que cumplieron 30 días sin que
 * llegara ninguna reclamación — ver AccountClaim y el router público
 * accountClaims.router.ts.
 *
 * Si SÍ llegó una reclamación, esta rutina la deja en paz por completo
 * mientras siga PENDING (la resuelve un admin/dev a mano, aceptando o
 * rechazando desde el panel — un rechazo ya dispara el borrado ahí mismo,
 * sin esperar a que pase por acá). Solo revisa cuentas sin ninguna
 * reclamación en absoluto.
 *
 * Un tick por hora alcanza de sobra — a diferencia de los demás
 * schedulers de este archivo, acá no hay nadie esperando una respuesta en
 * tiempo real, la ventana de 30 días no se entera de la diferencia entre
 * 10 segundos y una hora.
 */
const TICK_MS = 60 * 60 * 1000;
const GRACE_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 20;

let timer: NodeJS.Timeout | null = null;
let shuttingDown = false;

async function findExpiredUserIds(): Promise<string[]> {
  const cutoff = new Date(Date.now() - GRACE_PERIOD_MS);
  const candidates = await prisma.user.findMany({
    where: { pendingDeletionAt: { lte: cutoff } },
    select: { id: true, email: true },
    take: BATCH_SIZE,
  });
  if (candidates.length === 0) return [];

  const claimedEmails = await prisma.accountClaim.findMany({
    where: { email: { in: candidates.map((c) => c.email) } },
    select: { email: true },
  });
  const claimedEmailSet = new Set(claimedEmails.map((c) => c.email));

  return candidates.filter((c) => !claimedEmailSet.has(c.email)).map((c) => c.id);
}

async function deleteUserForGood(userId: string): Promise<void> {
  const photos = await prisma.photo.findMany({ where: { userId }, select: { url: true } });
  await Promise.all(photos.map((photo) => deletePhotoFile(photo.url)));
  await prisma.user.delete({ where: { id: userId } });
}

async function tick(): Promise<void> {
  if (shuttingDown) return;
  try {
    const userIds = await findExpiredUserIds();
    for (const userId of userIds) {
      if (shuttingDown) break;
      try {
        await deleteUserForGood(userId);
      } catch (err) {
        reportError(err, { source: "accountDeletionScheduler.deleteUserForGood", userId });
      }
    }
  } catch (err) {
    reportError(err, { source: "accountDeletionScheduler.tick" });
  } finally {
    if (!shuttingDown) timer = setTimeout(() => void tick(), TICK_MS);
  }
}

export function startAccountDeletionScheduler(): void {
  if (timer) return;
  shuttingDown = false;
  timer = setTimeout(() => void tick(), TICK_MS);
}

export function stopAccountDeletionScheduler(): void {
  shuttingDown = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
