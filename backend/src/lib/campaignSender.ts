import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { sendCampaignEmail } from "./mailer";
import { sendWhatsappTemplate } from "./twilio";
import { signUnsubscribeToken } from "./unsubscribeToken";
import { campaignEmail } from "./emailTemplates";
import { env } from "../config/env";

// Envío escalonado construido sobre Postgres (sin cola/Redis — ver el plan de
// la sesión que agregó esto). Un solo timer por proceso, agendado con
// setTimeout recursivo (nunca setInterval): el siguiente tick solo se agenda
// cuando el anterior terminó de verdad, así un lote lento nunca se solapa con
// el siguiente y manda el mismo mensaje dos veces.
const TICK_MS = 10_000;
const STUCK_THRESHOLD_MS = 5 * 60 * 1000;
// Techo duro independiente de lo que pida el admin — protege contra un valor
// mal puesto que dispare una alerta de spam en el dominio de envío. No hay un
// número "investigado como exacto" del límite real de Resend/Twilio por
// segundo, así que esto es una constante conservadora, ajustable a mano.
const HARD_MAX_PER_MINUTE = 300;

let timer: NodeJS.Timeout | null = null;
let shuttingDown = false;

function clampRate(sendRatePerMinute: number): number {
  return Math.min(sendRatePerMinute, HARD_MAX_PER_MINUTE);
}

function batchSizeForTick(sendRatePerMinute: number): number {
  const ticksPerMinute = 60_000 / TICK_MS;
  return Math.max(1, Math.ceil(clampRate(sendRatePerMinute) / ticksPerMinute));
}

// Reclamo atómico — "leer PENDING y mandar" tiene una ventana de carrera real
// (dos ticks solapados, o más de una instancia del proceso), así que esto
// necesita SQL crudo: Prisma no tiene forma de expresar un UPDATE con LIMIT.
// FOR UPDATE SKIP LOCKED es lo que hace esto seguro incluso con más de un
// proceso leyendo al mismo tiempo.
async function claimBatch(campaignId: string, batchSize: number): Promise<{ id: string; userId: string }[]> {
  return prisma.$queryRaw<{ id: string; userId: string }[]>`
    UPDATE "CampaignRecipient"
    SET status = 'SENDING', "claimedAt" = now()
    WHERE id IN (
      SELECT id FROM "CampaignRecipient"
      WHERE "campaignId" = ${campaignId} AND status = 'PENDING'
      ORDER BY id
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, "userId"
  `;
}

// Una fila que quedó en SENDING por más de unos minutos es señal de un crash
// a mitad de lote — se recupera de vuelta a PENDING en vez de quedar en limbo
// para siempre.
async function reclaimStuck(): Promise<void> {
  await prisma.campaignRecipient.updateMany({
    where: { status: "SENDING", claimedAt: { lt: new Date(Date.now() - STUCK_THRESHOLD_MS) } },
    data: { status: "PENDING", claimedAt: null },
  });
}

// Un 429/5xx del proveedor es temporal — se reintenta en un tick siguiente en
// vez de marcarse FAILED. Cualquier otra cosa (email inválido, plantilla de
// WhatsApp rechazada) es terminal. Ante un error de forma desconocida, es más
// seguro reintentar que perder el envío en silencio.
function isRetryable(err: unknown): boolean {
  if (err && typeof err === "object") {
    const status = (err as { statusCode?: unknown }).statusCode ?? (err as { status?: unknown }).status;
    if (typeof status === "number") return status === 429 || status >= 500;
  }
  return true;
}

interface ClaimedRecipient {
  id: string;
  userId: string;
}

async function sendOne(
  campaign: { id: string; channel: string; subject: string | null; content: Prisma.JsonValue },
  recipient: ClaimedRecipient
): Promise<void> {
  // Re-chequeo de elegibilidad justo antes de mandar, no solo al iniciar la
  // campaña — si alguien se desuscribió o fue suspendido después del
  // snapshot, se marca SKIPPED en vez de SENT.
  const user = await prisma.user.findUnique({
    where: { id: recipient.userId },
    select: { email: true, phone: true, suspendedAt: true, marketingOptOut: true },
  });
  if (!user || user.suspendedAt || user.marketingOptOut) {
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: { status: "SKIPPED", error: "No longer eligible" },
    });
    return;
  }

  try {
    if (campaign.channel === "EMAIL") {
      // El contenido se guarda estructurado (encabezado/párrafos/CTA), no
      // como HTML ya armado — así el link de "darse de baja" se arma fresco
      // por destinatario acá, en vez de necesitar un reemplazo de texto sobre
      // HTML ya generado.
      const content = campaign.content as { heading: string; bodyParagraphs: string[]; ctaLabel?: string; ctaUrl?: string };
      const unsubscribeUrl = `${env.BACKEND_URL}/unsubscribe?userId=${recipient.userId}&token=${signUnsubscribeToken(recipient.userId)}`;
      await sendCampaignEmail({
        to: user.email,
        subject: campaign.subject ?? "",
        html: campaignEmail({ ...content, unsubscribeUrl }),
        unsubscribeUrl,
      });
    } else {
      if (!user.phone) {
        await prisma.campaignRecipient.update({
          where: { id: recipient.id },
          data: { status: "SKIPPED", error: "No phone on file" },
        });
        return;
      }
      const content = campaign.content as { templateSid: string; variables: Record<string, string> };
      await sendWhatsappTemplate({ toPhone: user.phone, templateSid: content.templateSid, variables: content.variables });
    }
    await prisma.campaignRecipient.update({ where: { id: recipient.id }, data: { status: "SENT", sentAt: new Date() } });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (isRetryable(err)) {
      // Vuelve a PENDING (no queda un contador de reintentos — un 429/5xx
      // persistente simplemente se reintenta cada tick, que ya es un ritmo
      // suave; no vale la pena una lógica de backoff más elaborada acá).
      await prisma.campaignRecipient.update({ where: { id: recipient.id }, data: { status: "PENDING", claimedAt: null } });
    } else {
      await prisma.campaignRecipient.update({ where: { id: recipient.id }, data: { status: "FAILED", error: message } });
    }
  }
}

async function runTick(): Promise<void> {
  await reclaimStuck();

  const campaign = await prisma.campaign.findFirst({
    where: { status: "SENDING" },
    orderBy: { startedAt: "asc" },
  });
  if (!campaign) return;

  const batch = await claimBatch(campaign.id, batchSizeForTick(campaign.sendRatePerMinute));
  for (const recipient of batch) {
    if (shuttingDown) break;
    await sendOne(campaign, recipient);
  }

  const remaining = await prisma.campaignRecipient.count({
    where: { campaignId: campaign.id, status: { in: ["PENDING", "SENDING"] } },
  });
  if (remaining === 0) {
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "COMPLETED", completedAt: new Date() } });
  }
}

async function scheduleNext(): Promise<void> {
  if (shuttingDown) return;
  try {
    await runTick();
  } catch (err) {
    console.error("campaignSender tick failed", err);
  }
  if (!shuttingDown) {
    timer = setTimeout(() => void scheduleNext(), TICK_MS);
  }
}

export function startCampaignSender(): void {
  if (timer) return;
  timer = setTimeout(() => void scheduleNext(), TICK_MS);
}

// No deja que arranque un tick nuevo antes de que el proceso termine de
// cerrar — sin esto, un tick podría dispararse después de que Prisma se
// desconecte durante el shutdown.
export function stopCampaignSender(): void {
  shuttingDown = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}
