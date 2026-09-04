import { Server as SocketIOServer } from "socket.io";
import type { Match, NpcProfile, NpcRelationship, NpcReplyKind, Prisma } from "@prisma/client";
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
import { enqueueHandoffIfNeeded } from "../../lib/npcHandoff";
import { getHourInCountry, isWithinHourWindow } from "../../lib/timezones";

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

const NIGHT_OWL_ACTIVE_WINDOW: [number, number] = [22, 4]; // 10pm–4am
const EARLY_BIRD_ACTIVE_WINDOW: [number, number] = [5, 10]; // 5am–10am
const ACTIVE_WINDOW_FACTOR = 0.5;
const INACTIVE_WINDOW_FACTOR = 1.5;
const MIN_DELAY_FLOOR_MS = 500;
const MAX_DELAY_FLOOR_MS = 1000;

// Override puntual por pareja (npc, persona real) — ver el comentario del
// campo en schema.prisma. Ambas o ninguna: un solo campo puesto (no debería
// pasar nunca desde el código, pero por si acaso una edición manual deja algo
// a medias) cae de vuelta al ritmo normal del personaje en vez de arriesgar
// una mitad de par sin sentido (ej. min=30s con max=6000ms del default).
export function resolveBaseReplyDelayRange(
  npcProfile: Pick<NpcProfile, "replyDelayMinMs" | "replyDelayMaxMs">,
  relationship: Pick<NpcRelationship, "replyDelayMinMsOverride" | "replyDelayMaxMsOverride">
): [number, number] {
  if (relationship.replyDelayMinMsOverride != null && relationship.replyDelayMaxMsOverride != null) {
    return [relationship.replyDelayMinMsOverride, relationship.replyDelayMaxMsOverride];
  }
  return [npcProfile.replyDelayMinMs, npcProfile.replyDelayMaxMs];
}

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
// Aperturas del personaje tras un match, cuando nadie ha escrito todavía.
//
// Deliberadamente son plantillas y no una generación con IA. Un saludo de
// apertura son cinco palabras en las que la voz del personaje apenas se nota,
// mientras que generarlo añadiría una llamada por match y un modo de fallo
// real: que se cuele texto meta del estilo "acabas de hacer match, escribe tu
// primer mensaje". Así abre la gente de verdad en una app de citas.
const OPENERS = [
  "holaa, como estas?",
  "hola! que tal tu dia?",
  "heyy, como vas?",
  "hola, un gusto :)",
  "holaa! como va todo?",
  "hey! que mas?",
  "hola, como amaneciste?",
];

/**
 * Encola la respuesta del personaje. NO la genera: eso lo hace
 * deliverNpcReply, disparado por npcReplyScheduler cuando llega la hora.
 *
 * La cola resuelve dos problemas a la vez. Antes esto era un setTimeout en
 * memoria, así que cada despliegue perdía en silencio toda respuesta pendiente
 * —con los presets de "Ocupada, 2-15 min" eso deja conversaciones donde la
 * persona escribió y el personaje nunca contestó—. Y como la fila es única por
 * conversación, tres mensajes seguidos de la persona ya no encolan tres
 * generaciones que se pisan y triplican el costo: actualizan la misma fila y
 * corren la hora, así que el personaje responde una sola vez a todo junto, que
 * además es como responde alguien de verdad.
 */
export async function scheduleNpcReplyIfApplicable(
  match: Match,
  otherUserId: string,
  kind: NpcReplyKind = "REPLY"
): Promise<void> {
  // Interruptores del panel, antes de cualquier consulta pesada: apagar las
  // respuestas de IA o superar el tope de gasto corta acá, sin llegar a Bedrock.
  if (!(await getBooleanSetting("ai_replies_enabled"))) return;
  if (await isAiBudgetExceeded()) {
    console.warn("scheduleNpcReplyIfApplicable: tope de gasto diario de IA alcanzado");
    return;
  }

  const npcProfile = await prisma.npcProfile.findUnique({ where: { userId: otherUserId } });
  if (!npcProfile || !npcProfile.active) return;

  // Solo el bot maestro conversa. Un bot decorativo —cuyo systemPrompt es el
  // placeholder "Perfil decorativo — no participa en conversaciones"— respondía
  // con Bedrock si alguien lograba abrirle un chat (ver la guarda gemela en
  // likes.router.ts /message-request): gastaba dinero y decía incoherencias.
  if (npcProfile.matchBehavior !== "FEATURED_MATCH") return;

  const recipientId = match.userAId === otherUserId ? match.userBId : match.userAId;

  // La hora que importa para el chronotype es la del país del personaje, no
  // la del servidor (que corre en UTC) — un "night_owl" de Costa Rica debe
  // responder rápido de madrugada EN Costa Rica, no cuando en Costa Rica es
  // media tarde. Ver timezones.ts.
  const npcCountryProfile = await prisma.profile.findUnique({
    where: { userId: otherUserId },
    select: { country: true },
  });
  const chronotype = readChronotype(npcProfile.lifestyle);
  // Override puntual por pareja (npc, persona real) — ver el comentario del
  // campo en schema.prisma. El chronotype igual se le aplica encima: es
  // "más rápido en general para esta persona", no "instantáneo sin importar
  // la hora".
  const relationship = await getOrCreateRelationship(otherUserId, recipientId);
  const hasOverride =
    relationship.replyDelayMinMsOverride != null && relationship.replyDelayMaxMsOverride != null;
  const [baseMinMs, baseMaxMs] = hasOverride
    ? [relationship.replyDelayMinMsOverride as number, relationship.replyDelayMaxMsOverride as number]
    : [npcProfile.replyDelayMinMs, npcProfile.replyDelayMaxMs];
  const [adjustedMinMs, adjustedMaxMs] = applyChronotypeAdjustment(
    baseMinMs,
    baseMaxMs,
    chronotype,
    getHourInCountry(npcCountryProfile?.country)
  );
  const dueAt = new Date(Date.now() + randomDelayMs(adjustedMinMs, adjustedMaxMs));

  await prisma.npcReplyQueue.upsert({
    where: { matchId: match.id },
    create: { matchId: match.id, npcUserId: otherUserId, realUserId: recipientId, kind, dueAt },
    // Corre la hora: si la persona sigue escribiendo, el personaje espera a que
    // termine en vez de contestar a cada mensaje por separado. `attempts` vuelve
    // a cero porque esto es una respuesta nueva, no el reintento de una fallida.
    update: { dueAt, kind, status: "PENDING", claimedAt: null, attempts: 0 },
  });
}

/**
 * Genera y envía la respuesta del personaje. La llama el scheduler cuando la
 * fila de la cola vence — nunca el camino de la petición.
 *
 * Lanza si algo falla, para que el scheduler pueda devolver la fila a PENDING y
 * reintentarla.
 */
export async function deliverNpcReply(
  io: SocketIOServer,
  input: { matchId: string; npcUserId: string; realUserId: string; kind: NpcReplyKind }
): Promise<void> {
  const { matchId, npcUserId: otherUserId, realUserId: recipientId, kind } = input;

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match || match.unmatchedAt) return;

  const npcProfile = await prisma.npcProfile.findUnique({ where: { userId: otherUserId } });
  if (!npcProfile || !npcProfile.active || npcProfile.matchBehavior !== "FEATURED_MATCH") return;

  // Se revalidan acá: entre encolar y entregar pudieron pasar minutos, y en ese
  // rato alguien pudo apagar la IA o cruzarse el tope de gasto.
  if (!(await getBooleanSetting("ai_replies_enabled"))) return;
  if (await isAiBudgetExceeded()) return;

  const relationship = await getOrCreateRelationship(otherUserId, recipientId);
  const phoneAllowed = canSharePhone(relationship, npcProfile);

  const emitTyping = () =>
    io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("typing", {
      matchId: match.id,
      userId: otherUserId,
    });

  let replyBody: string;

  if (kind === "OPENER") {
    // Sin historial no hay nada que generar: es un saludo. Ver OPENERS.
    replyBody = OPENERS[Math.floor(Math.random() * OPENERS.length)];
  } else {
    const recentMessages = await prisma.message.findMany({
      where: { matchId: match.id },
      orderBy: { createdAt: "desc" },
      take: RECENT_WINDOW,
    });

    // Nada que responder — puede pasar si los mensajes se borraron entre encolar
    // y entregar.
    if (recentMessages.length === 0) return;

    // El personaje solo "lee" español: de un mensaje suyo se usa su propio
    // `body` (ya está en español); de uno de la persona se usa `translatedBody`
    // si existe, o el `body` tal cual cuando nunca hizo falta traducir. Esto es
    // transparente para el router y el generador, que nunca ven la traducción.
    const history: NpcReplyTurn[] = recentMessages.reverse().map((message) => ({
      role: message.senderId === otherUserId ? "npc" : "user",
      content:
        message.senderId === otherUserId ? message.body : (message.translatedBody ?? message.body),
    }));

    replyBody = await withTypingKeepAlive(
      emitTyping,
      generateNpcReply({
        // La personalidad fija (las 12 categorías) más el estado de ESTA
        // relación. Si puede dar el número se decide en código; al modelo solo
        // se le dice si está permitido.
        systemPrompt:
          npcProfile.systemPrompt +
          buildRelationshipPromptBlock(relationship, {
            canSharePhone: phoneAllowed,
            phone: npcProfile.contactPhone,
          }),
        history,
        matchId: match.id,
        userId: recipientId,
        allowedPhone: phoneAllowed ? npcProfile.contactPhone : null,
      })
    );
  }

  // Idiomas de ambos, resueltos una vez: no cambian entre fragmentos.
  const [npcLangProfile, recipientLangProfile] = await Promise.all([
    prisma.profile.findUnique({ where: { userId: otherUserId }, select: { primaryLanguage: true } }),
    prisma.profile.findUnique({
      where: { userId: recipientId },
      select: { primaryLanguage: true, autoTranslate: true },
    }),
  ]);
  const translationDecision =
    recipientLangProfile && !recipientLangProfile.autoTranslate
      ? { translate: false as const, targetLang: "es" }
      : shouldTranslate(npcLangProfile?.primaryLanguage ?? null, recipientLangProfile?.primaryLanguage ?? null);

  // Una persona real no manda un párrafo largo de una — lo parte en varios
  // mensajes. El primero sale ya (la espera de Bedrock ya hizo de "escribiendo");
  // del segundo en adelante se reemite el indicador y se espera un tiempo
  // proporcional a ESE fragmento.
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

  // Una sola notificación por intercambio, con el texto completo — una por
  // fragmento sería spam para lo que en realidad es una sola respuesta.
  const npcName = await prisma.profile.findUnique({
    where: { userId: otherUserId },
    select: { name: true },
  });
  void createNotification({
    userId: recipientId,
    type: "MESSAGE",
    literal: { title: npcName?.name ?? "Nuevo mensaje", body: replyBody },
    linkPath: `/matches/${match.id}`,
    // Mismo motivo que chat.gateway.ts: Mensajes.tsx ya muestra esto como no
    // leído por su cuenta, no hace falta duplicarlo en Notificaciones.
    persist: false,
  });

  // Si acabó de entregar su número, se deja marcado: es el punto de no retorno
  // y el disparador del traspaso. Se comprueba sobre el texto realmente
  // enviado, no sobre la intención.
  if (phoneAllowed && !relationship.phoneSharedAt && npcProfile.contactPhone) {
    const digitsOnly = (value: string) => value.replace(/\D/g, "");
    if (digitsOnly(replyBody).includes(digitsOnly(npcProfile.contactPhone))) {
      await prisma.npcRelationship.update({
        where: { id: relationship.id },
        data: { phoneSharedAt: new Date() },
      });
      // El mensaje ya se le mandó al usuario arriba — esto nunca debe
      // demorar ni romper esa entrega, por eso enqueueHandoffIfNeeded
      // atrapa sus propios errores y no hace falta un catch acá también.
      await enqueueHandoffIfNeeded(relationship, npcProfile, match);
    }
  }

  // Refresco del estado en segundo plano. Si no toca todavía, sale solo.
  void refreshRelationshipIfDue(otherUserId, recipientId, match.id);
}
