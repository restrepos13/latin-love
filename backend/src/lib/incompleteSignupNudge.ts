import { prisma } from "./prisma";
import { env } from "../config/env";
import { sendIncompleteSignupReminderEmail } from "./mailer";

// Mismo patrón que engagementNudges.ts (setTimeout recursivo, sin cola) —
// esto es todavía más espaciado, un empujón de una sola vez por cuenta, no
// una reacción en tiempo real.
const TICK_MS = 30 * 60 * 1000;
// Cuánto esperar desde el registro antes de asumir que la persona no va a
// volver sola a terminar su perfil. Ni tan corto (todavía puede estar en
// medio del flujo) ni tan largo (para entonces ya perdió el impulso).
const NUDGE_DELAY_MS = 6 * 60 * 60 * 1000;
const BATCH_SIZE = 100;

let timer: NodeJS.Timeout | null = null;
let shuttingDown = false;

async function nudgeIncompleteSignups(): Promise<void> {
  const users = await prisma.user.findMany({
    where: {
      role: "USER",
      isNpc: false,
      suspendedAt: null,
      pendingDeletionAt: null,
      profile: { is: null },
      incompleteSignupNudgeSentAt: null,
      createdAt: { lt: new Date(Date.now() - NUDGE_DELAY_MS) },
    },
    select: { id: true, email: true, photos: { take: 1, select: { id: true } } },
    take: BATCH_SIZE,
  });

  for (const user of users) {
    try {
      // No se marca si esto lanza (ver sendIncompleteSignupReminderEmail):
      // se reintenta en el próximo tick en vez de perder el envío en
      // silencio por una falla transitoria del proveedor.
      await sendIncompleteSignupReminderEmail(
        user.email,
        user.photos.length > 0,
        `${env.FRONTEND_URL}/onboarding`
      );
      await prisma.user.update({ where: { id: user.id }, data: { incompleteSignupNudgeSentAt: new Date() } });
    } catch (err) {
      console.error("incompleteSignupNudge: failed for user", user.id, err);
    }
  }
}

async function runTick(): Promise<void> {
  await nudgeIncompleteSignups();
}

// Exportado igual que runEngagementNudgesTick — invocarlo directo en una
// verificación en vivo es más práctico que esperar un tick real de 30 min.
export const runIncompleteSignupNudgeTick = runTick;

async function scheduleNext(): Promise<void> {
  if (shuttingDown) return;
  try {
    await runTick();
  } catch (err) {
    console.error("incompleteSignupNudge tick failed", err);
  }
  if (!shuttingDown) {
    timer = setTimeout(() => void scheduleNext(), TICK_MS);
  }
}

export function startIncompleteSignupNudge(): void {
  if (timer) return;
  timer = setTimeout(() => void scheduleNext(), TICK_MS);
}

export function stopIncompleteSignupNudge(): void {
  shuttingDown = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
