import { Server as SocketIOServer } from "socket.io";
import type { Match, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { userRoom } from "../../realtime/socket";
import { generateNpcReply, splitIntoMessageFragments, type NpcReplyTurn } from "../../lib/npcReply";
import { createNotification } from "../notifications/notifications.service";
import { shouldTranslate, translateText } from "../../lib/translation";
import { getBooleanSetting, isAiBudgetExceeded } from "../../lib/settings";
import {
  RECENT_WINDOW,
  buildRelationshipPromptBlock,
  canSharePhone,
  getOrCreateRelationship,
  refreshRelationshipIfDue,
} from "../../lib/npcRelationship";

function randomDelayMs(min: number, max: number): number {
  return Math.floor(min + Math.random() * (max - min));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// El frontend autolimpia "escribiendo..." 3s después del último evento
// "typing" recibido — cualquier espera más larga que eso (la llamada a
// Bedrock, o la pausa entre fragmentos, que puede llegar a
// MAX_FRAGMENT_DELAY_MS) hace que el indicador desaparezca antes de que
// llegue el siguiente mensaje. Se reemite cada 2.5s mientras dure `work`.
const TYPING_KEEPALIVE_INTERVAL_MS = 2500;

function withTypingKeepAlive<T>(emitTyping: () => void, work: Promise<T>): Promise<T> {
  emitTyping();
  const interval = setInterval(emitTyping, TYPING_KEEPALIVE_INTERVAL_MS);
  return work.finally(() => clearInterval(interval));
}

// Simula cuánto tardaría alguien en teclear ESE fragmento — el primero se
// manda apenas vuelve Bedrock (esa latencia real ya hace de "está
// escribiendo"), estos delays son solo para el segundo fragmento en
// adelante, cuando ya hay más de uno.
const MIN_FRAGMENT_DELAY_MS = 800;
const MAX_FRAGMENT_DELAY_MS = 4500;
const TYPING_CHARS_PER_MINUTE = 600;

function typingDelayForFragment(fragment: string): number {
  const raw = (fragment.length / TYPING_CHARS_PER_MINUTE) * 60_000;
  return Math.min(MAX_FRAGMENT_DELAY_MS, Math.max(MIN_FRAGMENT_DELAY_MS, raw));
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
  // Interruptores del panel, antes de cualquier consulta: apagar las respuestas
  // de IA o superar el tope de gasto diario debe cortar acá, sin llegar a
  // Bedrock. El usuario simplemente no recibe respuesta, que es el mismo
  // comportamiento que si el personaje estuviera inactivo.
  if (!(await getBooleanSetting("ai_replies_enabled"))) return;
  if (await isAiBudgetExceeded()) {
    console.warn("scheduleNpcReplyIfApplicable: tope de gasto diario de IA alcanzado");
    return;
  }

  const npcProfile = await prisma.npcProfile.findUnique({ where: { userId: otherUserId } });
  if (!npcProfile || !npcProfile.active) return;

  // Solo el bot destacado conversa. Antes acá solo se miraba `active`, así que
  // un bot decorativo —cuyo systemPrompt es el placeholder "Perfil decorativo —
  // no participa en conversaciones"— respondía con Bedrock si alguien lograba
  // abrirle un chat (ver la guarda gemela en likes.router.ts /message-request).
  // Gastaba dinero real y decía incoherencias.
  if (npcProfile.matchBehavior !== "FEATURED_MATCH") return;

  // Se resuelve acá arriba porque el estado de la relación lo necesita, y ese
  // estado hace falta antes de armar el prompt.
  const recipientId = match.userAId === otherUserId ? match.userBId : match.userAId;

  // Estado de ESTA relación (por persona, no del personaje). Lo viejo vive
  // comprimido en el resumen y solo la ventana reciente viaja textual, así que
  // subir esta ventana ya no significa "recordar más": significa recordar mejor
  // lo inmediato. Lo anterior ya no se pierde.
  const relationship = await getOrCreateRelationship(otherUserId, recipientId);

  const recentMessages = await prisma.message.findMany({
    where: { matchId: match.id },
    orderBy: { createdAt: "desc" },
    take: RECENT_WINDOW,
  });

  // El bot solo "lee" español: para un mensaje del bot se usa su propio
  // `body` (ya es español); para uno del humano se usa `translatedBody` si
  // existe (la versión en español que ya calculó chat.gateway.ts al
  // enviarlo) o `body` tal cual si el humano ya tiene primaryLanguage "es" y
  // nunca hizo falta traducir. Esto es transparente para el router y el
  // generador de respuesta — nunca ven que existe traducción de por medio.
  // Caso límite aceptado: si hacía falta traducir pero los dos intentos de
  // translateText fallaron (ver translation.ts), `translatedBody` también
  // queda null — acá no hay forma de distinguir eso de "nunca hizo falta" sin
  // reintentar la traducción bajo demanda (agregaría latencia real a cada
  // respuesta solo para reconstruir historial viejo), así que se cae al
  // `body` original sin traducir en ese caso raro, en vez de bloquear la
  // respuesta del bot.
  const history: NpcReplyTurn[] = recentMessages
    .reverse()
    .map((message) => ({
      role: message.senderId === otherUserId ? "npc" : "user",
      content: message.senderId === otherUserId ? message.body : (message.translatedBody ?? message.body),
    }));

  const phoneAllowed = canSharePhone(relationship, npcProfile);

  const chronotype = readChronotype(npcProfile.lifestyle);
  const [adjustedMinMs, adjustedMaxMs] = applyChronotypeAdjustment(
    npcProfile.replyDelayMinMs,
    npcProfile.replyDelayMaxMs,
    chronotype,
    new Date().getHours()
  );
  const delayMs = randomDelayMs(adjustedMinMs, adjustedMaxMs);

  // El usuario real de esta conversación (no el NPC) — es quien se atribuye
  // en AiUsageLog.userId para que el panel de gasto de IA muestre "cuánto
  // cuesta responderle a este usuario", no siempre el mismo id de bot.
  // (recipientId ya se resolvió arriba, junto al estado de la relación.)

  // Idiomas de ambos participantes, resueltos una sola vez (no cambian
  // fragmento a fragmento) — el bot casi siempre tiene primaryLanguage "es",
  // pero se lee del perfil real en vez de asumirlo, por si alguna vez no
  // está configurado así.
  const [npcLangProfile, recipientLangProfile] = await Promise.all([
    prisma.profile.findUnique({ where: { userId: otherUserId }, select: { primaryLanguage: true } }),
    prisma.profile.findUnique({
      where: { userId: recipientId },
      select: { primaryLanguage: true, autoTranslate: true },
    }),
  ]);
  // Mismo interruptor que en el chat entre personas (ver chat.gateway.ts): si
  // el usuario apagó la traducción, recibe el español original del bot.
  const translationDecision =
    recipientLangProfile && !recipientLangProfile.autoTranslate
      ? { translate: false as const, targetLang: "es" }
      : shouldTranslate(npcLangProfile?.primaryLanguage ?? null, recipientLangProfile?.primaryLanguage ?? null);

  setTimeout(() => {
    void (async () => {
      try {
        const emitTyping = () =>
          io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("typing", {
            matchId: match.id,
            userId: otherUserId,
          });

        const replyBody = await withTypingKeepAlive(
          emitTyping,
          generateNpcReply({
            // La personalidad fija del personaje (las 12 categorías) más el
            // estado de esta relación concreta. La decisión de si puede dar el
            // número se toma acá, en código, y al modelo solo se le dice si
            // está permitido: dejársela decidir a él haría el comportamiento
            // imposible de auditar y fácil de forzar insistiendo.
            systemPrompt:
              npcProfile.systemPrompt +
              buildRelationshipPromptBlock(relationship, {
                canSharePhone: phoneAllowed,
                phone: npcProfile.contactPhone,
              }),
            history,
            matchId: match.id,
            userId: recipientId,
            // Solo se levanta el filtro cuando la confianza ya alcanza el
            // umbral: si no, el número sigue siendo contenido prohibido.
            allowedPhone: phoneAllowed ? npcProfile.contactPhone : null,
          })
        );

        // Una persona real no manda un párrafo largo de una — lo divide en
        // varios mensajes seguidos. El primero se manda ya (la espera de
        // Bedrock ya cumplió el rol de "está escribiendo"); del segundo en
        // adelante se reemite "typing" y se espera un tiempo proporcional a
        // ese fragmento, no al mensaje completo.
        const fragments = splitIntoMessageFragments(replyBody);
        for (let i = 0; i < fragments.length; i += 1) {
          if (i > 0) {
            await withTypingKeepAlive(emitTyping, sleep(typingDelayForFragment(fragments[i])));
          }

          let message = await prisma.message.create({
            data: { matchId: match.id, senderId: otherUserId, body: fragments[i] },
          });

          if (translationDecision.translate) {
            const translated = await translateText(fragments[i], translationDecision.targetLang);
            if (translated) {
              message = await prisma.message.update({
                where: { id: message.id },
                data: { translatedBody: translated, translatedLang: translationDecision.targetLang },
              });
            }
          }

          io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("message:new", message);
        }

        // Una sola notificación por todo el intercambio, con el texto
        // completo — una por fragmento sería spam de notificaciones para
        // lo que en realidad es una sola respuesta. (recipientId se calculó
        // arriba, antes del setTimeout, para reusarlo también en el registro
        // de gasto de generateNpcReply.)
        const npcName = await prisma.profile.findUnique({ where: { userId: otherUserId }, select: { name: true } });
        void createNotification({
          userId: recipientId,
          type: "MESSAGE",
          title: npcName?.name ?? "Nuevo mensaje",
          body: replyBody,
          linkPath: `/matches/${match.id}`,
        });

        // Si el personaje acabó de entregar su número, se deja marcado. Es el
        // punto de no retorno de la relación y el disparador de la secuencia de
        // traspaso a la otra plataforma. Se comprueba sobre el texto realmente
        // enviado, no sobre la intención: solo cuenta si el número salió.
        if (phoneAllowed && !relationship.phoneSharedAt && npcProfile.contactPhone) {
          const digitsOnly = (value: string) => value.replace(/\D/g, "");
          if (digitsOnly(replyBody).includes(digitsOnly(npcProfile.contactPhone))) {
            await prisma.npcRelationship.update({
              where: { id: relationship.id },
              data: { phoneSharedAt: new Date() },
            });
          }
        }

        // Refresco del estado en segundo plano: nunca en el camino de la
        // respuesta, para no añadirle latencia. Si no toca todavía, sale solo.
        void refreshRelationshipIfDue(otherUserId, recipientId, match.id);
      } catch (err) {
        // Corre dentro de un setTimeout, fuera de cualquier request — sin este
        // catch, un fallo acá (ej. un error de Bedrock) es una promesa
        // rechazada sin manejar y tumba todo el proceso, no solo esta respuesta.
        console.error("scheduleNpcReplyIfApplicable timer callback failed", err);
      }
    })();
  }, delayMs);
}
