import { Server as SocketIOServer } from "socket.io";
import type { Match, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { userRoom } from "../../realtime/socket";
import { generateNpcReply, type NpcReplyTurn } from "../../lib/npcReply";
import { createNotification } from "../notifications/notifications.service";

const HISTORY_SIZE = 10;

function randomDelayMs(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min));
}

type Chronotype = "early_bird" | "night_owl" | "flexible";

// Lectura a mano y defensiva, separada del helper genérico de parseo de Json que
// usa admin.router.ts — este campo sí mueve comportamiento real (cuándo se
// entrega un mensaje), así que un valor corrupto o inesperado nunca debe poder
// romper el envío: siempre cae a "flexible" en vez de lanzar.
function readChronotype(lifestyle: Prisma.JsonValue | null | undefined): Chronotype {
  if (lifestyle && typeof lifestyle === "object" && !Array.isArray(lifestyle)) {
    const value = (lifestyle as Record<string, unknown>).chronotype;
    if (value === "early_bird" || value === "night_owl") return value;
  }
  return "flexible";
}

function isWithinHourWindow(hour: number, startHour: number, endHour: number): boolean {
  return startHour <= endHour
    ? hour >= startHour && hour < endHour
    : hour >= startHour || hour < endHour;
}

const NIGHT_OWL_ACTIVE_WINDOW: [number, number] = [22, 4]; // 10pm–4am
const EARLY_BIRD_ACTIVE_WINDOW: [number, number] = [5, 10]; // 5am–10am
const ACTIVE_WINDOW_FACTOR = 0.5;
const INACTIVE_WINDOW_FACTOR = 1.5;
const MIN_DELAY_FLOOR_MS = 500;
const MAX_DELAY_FLOOR_MS = 1000;

// Cada chronotype tiene su propia ventana activa (no es simplemente "lo opuesto"
// del otro) — un night_owl responde rápido de madrugada, un early_bird responde
// rápido temprano en la mañana; fuera de su ventana, ambos responden más lento.
// Hook liviano a propósito: no es un motor de simulación de vida completo.
export function applyChronotypeAdjustment(
  min: number,
  max: number,
  chronotype: Chronotype,
  hour: number
): [number, number] {
  if (chronotype === "flexible") return [min, max];

  const [start, end] = chronotype === "night_owl" ? NIGHT_OWL_ACTIVE_WINDOW : EARLY_BIRD_ACTIVE_WINDOW;
  const isActiveWindow = isWithinHourWindow(hour, start, end);
  const factor = isActiveWindow ? ACTIVE_WINDOW_FACTOR : INACTIVE_WINDOW_FACTOR;

  return [
    Math.max(MIN_DELAY_FLOOR_MS, Math.round(min * factor)),
    Math.max(MAX_DELAY_FLOOR_MS, Math.round(max * factor)),
  ];
}

export async function scheduleNpcReplyIfApplicable(
  io: SocketIOServer,
  match: Match,
  otherUserId: string
): Promise<void> {
  const npcProfile = await prisma.npcProfile.findUnique({ where: { userId: otherUserId } });
  if (!npcProfile || !npcProfile.active) return;

  const recentMessages = await prisma.message.findMany({
    where: { matchId: match.id },
    orderBy: { createdAt: "desc" },
    take: HISTORY_SIZE,
  });

  const history: NpcReplyTurn[] = recentMessages
    .reverse()
    .map((message) => ({
      role: message.senderId === otherUserId ? "npc" : "user",
      content: message.body,
    }));

  const chronotype = readChronotype(npcProfile.lifestyle);
  const [adjustedMinMs, adjustedMaxMs] = applyChronotypeAdjustment(
    npcProfile.replyDelayMinMs,
    npcProfile.replyDelayMaxMs,
    chronotype,
    new Date().getHours()
  );
  const delayMs = randomDelayMs(adjustedMinMs, adjustedMaxMs);

  setTimeout(() => {
    void (async () => {
      try {
        io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("typing", {
          matchId: match.id,
          userId: otherUserId,
        });

        const replyBody = await generateNpcReply({
          systemPrompt: npcProfile.systemPrompt,
          history,
        });

        const message = await prisma.message.create({
          data: { matchId: match.id, senderId: otherUserId, body: replyBody },
        });

        io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("message:new", message);

        const recipientId = match.userAId === otherUserId ? match.userBId : match.userAId;
        const npcName = await prisma.profile.findUnique({ where: { userId: otherUserId }, select: { name: true } });
        void createNotification({
          userId: recipientId,
          type: "MESSAGE",
          title: npcName?.name ?? "Nuevo mensaje",
          body: replyBody,
          linkPath: `/matches/${match.id}`,
        });
      } catch (err) {
        // Corre dentro de un setTimeout, fuera de cualquier request — sin este
        // catch, un fallo acá (ej. un error de Bedrock) es una promesa
        // rechazada sin manejar y tumba todo el proceso, no solo esta respuesta.
        console.error("scheduleNpcReplyIfApplicable timer callback failed", err);
      }
    })();
  }, delayMs);
}
