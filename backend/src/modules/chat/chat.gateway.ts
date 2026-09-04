import { Server as SocketIOServer, Socket } from "socket.io";
import { prisma } from "../../lib/prisma";
import { userRoom } from "../../realtime/socket";
import { detectViolation } from "../../lib/contentFilter";
import { scheduleNpcReplyIfApplicable } from "../npc/npc.service";
import { createNotification } from "../notifications/notifications.service";
import { notifyMatchActivated } from "../discovery/matchEvents";
import { shouldTranslate, translateText } from "../../lib/translation";

type SendAck = (response: { ok: true } | { ok: false; reason: string }) => void;

const MAX_MESSAGE_LENGTH = 2000;
// A diferencia del resto de la app (auth, reports, community, ...) que usa
// express-rate-limit por ruta HTTP, message:send es un evento de socket sin
// ese middleware — sin este límite propio, cada mensaje además dispara una
// llamada a Bedrock para traducir cuando los idiomas difieren, así que
// enviar en bucle era además un vector de gasto de IA sin freno.
const SEND_RATE_LIMIT_WINDOW_MS = 10_000;
const SEND_RATE_LIMIT_MAX = 15;
const sendTimestampsByUser = new Map<string, number[]>();

function isRateLimited(userId: string): boolean {
  const now = Date.now();
  const windowStart = now - SEND_RATE_LIMIT_WINDOW_MS;
  const recent = (sendTimestampsByUser.get(userId) ?? []).filter((t) => t > windowStart);
  recent.push(now);
  sendTimestampsByUser.set(userId, recent);
  return recent.length > SEND_RATE_LIMIT_MAX;
}

// Exportada para que los endpoints de Cupido IA (backend/src/modules/cupidoIa/cupidoIa.router.ts)
// reusen el mismo chequeo de "match existente, no unmatched, soy participante" en vez de
// re-escribirlo una cuarta vez (ya está duplicado 3 veces en el código existente).
//
// Bloqueo: si cualquiera de los dos bloqueó al otro (en cualquier dirección), el match deja
// de ser accesible para el chat — antes de este chequeo, bloquear a alguien no impedía que
// esa persona siguiera mandando mensajes ni que le siguieran llegando notificaciones.
export async function findParticipantMatch(matchId: string, userId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match || match.unmatchedAt) return null;
  if (match.userAId !== userId && match.userBId !== userId) return null;

  const otherId = match.userAId === userId ? match.userBId : match.userAId;
  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { userId, blockedUserId: otherId },
        { userId: otherId, blockedUserId: userId },
      ],
    },
    select: { id: true },
  });
  if (block) return null;

  return match;
}

function otherParticipant(match: { userAId: string; userBId: string }, userId: string): string {
  return match.userAId === userId ? match.userBId : match.userAId;
}

// Traduce un mensaje recién creado al idioma del destinatario, si hace falta
// (Profile.primaryLanguage de ambos participantes) — antes de emitir
// message:new, para que el payload del socket ya incluya la traducción sin
// un segundo viaje. Para dos personas con el mismo idioma (el caso común
// hoy, ambos en español) esto no hace ninguna llamada extra. Nunca lanza:
// si la traducción falla, el mensaje se manda igual, solo sin traducción.
async function translateMessageIfNeeded<T extends { id: string; senderId: string; body: string }>(
  message: T,
  recipientId: string
): Promise<T & { translatedBody: string | null; translatedLang: string | null }> {
  // Nunca debe poder colgar el envío del mensaje: a diferencia de
  // activatePendingMatchIfMutual (una tarea de fondo, void-lanzada), esta
  // función corre en el camino síncrono de message:send — sin este
  // try/catch, un error transitorio acá (ej. un blip de la base de datos al
  // buscar los perfiles) dejaba el mensaje ya creado pero sin ack ni
  // message:new, colgado del lado de quien lo mandó.
  try {
    const [senderProfile, recipientProfile] = await Promise.all([
      prisma.profile.findUnique({ where: { userId: message.senderId }, select: { primaryLanguage: true } }),
      prisma.profile.findUnique({
        where: { userId: recipientId },
        select: { primaryLanguage: true, autoTranslate: true },
      }),
    ]);

    // El destinatario apagó la traducción desde "Idiomas y traducción": recibe
    // el mensaje tal cual lo escribió la otra persona. Se chequea antes de
    // shouldTranslate para no gastar una llamada a Bedrock que igual se
    // descartaría.
    if (recipientProfile && !recipientProfile.autoTranslate) {
      return { ...message, translatedBody: null, translatedLang: null };
    }

    const decision = shouldTranslate(senderProfile?.primaryLanguage ?? null, recipientProfile?.primaryLanguage ?? null);
    if (!decision.translate) {
      return { ...message, translatedBody: null, translatedLang: null };
    }

    const translated = await translateText(message.body, decision.targetLang);
    if (!translated) {
      return { ...message, translatedBody: null, translatedLang: null };
    }

    await prisma.message.update({
      where: { id: message.id },
      data: { translatedBody: translated, translatedLang: decision.targetLang },
    });

    return { ...message, translatedBody: translated, translatedLang: decision.targetLang };
  } catch (err) {
    console.error("translateMessageIfNeeded failed", err);
    return { ...message, translatedBody: null, translatedLang: null };
  }
}

// Un match nace PENDING cuando viene de un mensaje previo al match (POST
// /likes/message-request — el remitente ya le había dado like al destinatario). Responder
// a ese mensaje cuenta como que el destinatario también da like: si con eso el like queda
// mutuo en ambas direcciones, el match pasa a ACTIVE y se dispara el mismo evento match:new
// (mismo payload que arma swipes.router.ts) para que aparezca el modal "¡Es un match!".
//
// Se llama como `void ...(...)` desde message:send — nunca debe lanzar sin capturar: sin un
// try/catch acá, un error transitorio (un blip de la base de datos) se vuelve una promesa
// rechazada sin manejar, y Node mata todo el proceso del backend por eso desde la v15 — no
// solo esta petición, todo el mundo conectado en ese momento.
async function activatePendingMatchIfMutual(
  io: SocketIOServer,
  match: { id: string; userAId: string; userBId: string },
  senderId: string
): Promise<void> {
  try {
    const recipientId = otherParticipant(match, senderId);

    await prisma.swipe.upsert({
      where: { fromUserId_toUserId: { fromUserId: senderId, toUserId: recipientId } },
      create: { fromUserId: senderId, toUserId: recipientId, action: "LIKE" },
      update: { action: "LIKE" },
    });

    const [forwardLike, reverseLike] = await Promise.all([
      prisma.swipe.findUnique({ where: { fromUserId_toUserId: { fromUserId: senderId, toUserId: recipientId } } }),
      prisma.swipe.findUnique({ where: { fromUserId_toUserId: { fromUserId: recipientId, toUserId: senderId } } }),
    ]);
    if (forwardLike?.action !== "LIKE" || reverseLike?.action !== "LIKE") return;

    // Puede que swipes.router.ts ya haya activado este mismo match por el otro lado (la
    // persona le dio like de vuelta desde "Te dieron like" casi al mismo tiempo que
    // respondía acá) — sin esto, ambos caminos disparan match:new y la notificación
    // por separado y la persona ve el popup de "¡es un match!" duplicado. No es una carrera
    // rara: pasa siempre que dos personas interactúan con la misma conexión pendiente casi
    // al mismo tiempo, algo común, no un caso extremo.
    //
    // El "leer estado, luego escribir" de antes tenía una ventana real: si este código y
    // swipes.router.ts leían "PENDING" antes de que cualquiera de los dos escribiera,
    // ambos pasaban el chequeo. El SELECT ... FOR UPDATE (dentro de una transacción)
    // bloquea la fila hasta que termine — swipes.router.ts hace el mismo bloqueo sobre
    // la misma fila, así que los dos caminos quedan serializados entre sí.
    const { updated, wasAlreadyActive } = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ status: string }[]>`
        SELECT status FROM "Match" WHERE id = ${match.id} FOR UPDATE
      `;
      const wasAlreadyActive = locked[0]?.status === "ACTIVE";
      const updated = await tx.match.update({ where: { id: match.id }, data: { status: "ACTIVE" } });
      return { updated, wasAlreadyActive };
    });
    if (wasAlreadyActive) return;

    await notifyMatchActivated(updated);
  } catch (err) {
    console.error("activatePendingMatchIfMutual failed", err);
  }
}

export function registerChatHandlers(io: SocketIOServer, socket: Socket) {
  const userId = socket.data.userId as string;

  if (socket.data.userRole !== "USER") return;

  socket.on(
    "message:send",
    async ({ matchId, body }: { matchId: string; body: unknown }, ack?: SendAck) => {
      // `body` solo está tipado por TypeScript, no validado en tiempo real —
      // un cliente de socket.io mal formado (o malicioso) puede mandar
      // cualquier cosa. Sin este chequeo explícito, un `body` no-string (ej.
      // un número) tira `body.trim is not a function` como excepción
      // síncrona dentro del handler async, y el `ack` nunca llega a
      // llamarse — el envío se queda colgado en vez de recibir el mismo
      // { ok: false, reason: "invalid" } que un body vacío ya recibe.
      if (typeof body !== "string" || !body.trim()) {
        ack?.({ ok: false, reason: "invalid" });
        return;
      }
      if (body.length > MAX_MESSAGE_LENGTH) {
        ack?.({ ok: false, reason: "too_long" });
        return;
      }
      if (isRateLimited(userId)) {
        ack?.({ ok: false, reason: "rate_limited" });
        return;
      }

      const match = await findParticipantMatch(matchId, userId);
      if (!match) {
        ack?.({ ok: false, reason: "invalid" });
        return;
      }

      const violation = await detectViolation(body);
      if (violation) {
        ack?.({ ok: false, reason: violation });
        return;
      }

      const created = await prisma.message.create({
        data: { matchId: match.id, senderId: userId, body },
      });

      const recipientId = otherParticipant(match, userId);
      const message = await translateMessageIfNeeded(created, recipientId);

      io.to(userRoom(match.userAId)).to(userRoom(match.userBId)).emit("message:new", message);
      ack?.({ ok: true });

      const senderProfile = await prisma.profile.findUnique({ where: { userId }, select: { name: true } });
      void createNotification({
        userId: recipientId,
        type: "MESSAGE",
        literal: {
          title: senderProfile?.name ?? "Nuevo mensaje",
          // Traducido al idioma del destinatario cuando aplica — antes mandaba
          // `body` crudo, así que el toast y el push siempre llegaban en el
          // idioma de quien escribió, sin importar la preferencia de quien lee.
          body: message.translatedBody ?? body,
        },
        linkPath: `/matches/${match.id}`,
        // Mensajes.tsx ya lleva su propio contador de "sin leer" por match en
        // tiempo real (ver message:new ahí) — sin esto, cada mensaje también
        // aparecía como una fila más en Notificaciones, duplicando la misma
        // información con un toast idéntico cada vez.
        persist: false,
      });

      if (match.status === "PENDING") {
        void activatePendingMatchIfMutual(io, match, userId);
      }

      void scheduleNpcReplyIfApplicable(match, recipientId);
    }
  );

  socket.on("typing", async ({ matchId }: { matchId: string }) => {
    const match = await findParticipantMatch(matchId, userId);
    if (!match) return;

    io.to(userRoom(otherParticipant(match, userId))).emit("typing", { matchId, userId });
  });

  socket.on("read", async ({ matchId }: { matchId: string }) => {
    const match = await findParticipantMatch(matchId, userId);
    if (!match) return;

    await prisma.message.updateMany({
      where: { matchId: match.id, senderId: { not: userId }, readAt: null },
      data: { readAt: new Date() },
    });

    io.to(userRoom(otherParticipant(match, userId))).emit("read", { matchId, readerId: userId });
  });
}
