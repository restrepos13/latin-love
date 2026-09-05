import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { createNotification } from "../notifications/notifications.service";
import { buildMatchPayload, notifyMatchActivated } from "./matchEvents";
import { getHourInCountry, isWithinHourWindow } from "../../lib/timezones";

const swipeSchema = z.object({
  toUserId: z.string().min(1),
  action: z.enum(["LIKE", "PASS"]),
});

// Rangos de espera para que un bot "responda" a un like — DECORATIVE_REJECT
// se siente como alguien que revisa el celular pronto y no le interesó.
// FEATURED_MATCH tiene un techo real de 3 horas (pedido explícito): que la
// destacada acepte el match tarda, pero no al punto de perder el interés de
// quien la está esperando.
const DECORATIVE_REJECT_DELAY_RANGE_MS: [number, number] = [5 * 60_000, 3 * 60 * 60_000];
const FEATURED_MATCH_DELAY_RANGE_MS: [number, number] = [15 * 60_000, 3 * 60 * 60_000];
// Aviso retroactivo ("ya se había interesado en ti") cuando rechazan a la
// destacada — más corto que su rango normal de match porque acá no hay
// nadie "decidiendo" nada, es solo el sistema revelando algo que ya pasó.
const MISSED_LIKE_NOTIFY_DELAY_RANGE_MS: [number, number] = [10 * 60_000, 6 * 60 * 60_000];

function randomDelayMs([min, max]: [number, number]): number {
  return Math.floor(min + Math.random() * (max - min));
}

// Sin importar qué tan nocturno sea el personaje (eso ya lo maneja el
// chronotype de sus respuestas, ver npc.service.ts), aceptar un match a las
// 3am no se ve real — nadie entra a decidir eso a esa hora. Si el delay
// aleatorio cayó ahí, se empuja de a poco hasta salir de la franja, en vez
// de volver a tirar el dado (así el delay elegido sigue siendo válido, solo
// se corre lo mínimo necesario).
const MATCH_ACCEPT_BLACKOUT_WINDOW: [number, number] = [1, 7]; // 1am–7am, hora del país del personaje
const BLACKOUT_NUDGE_STEP_MS = 30 * 60_000;
const MAX_BLACKOUT_NUDGES = 20; // cota de seguridad: la franja mide 6h, esto alcanza para 10h de margen

// `swipedAt` es opcional por compatibilidad con el uso anterior (sin techo,
// solo empuja hacia adelante). Cuando se pasa (el caso real, ver abajo), el
// empujón respeta además el techo duro de 3 horas desde el swipe: si
// empujar hacia adelante se pasaría de esas 3 horas, se intenta hacia atrás
// en su lugar (nunca antes del swipe mismo) — así el "máximo 3 horas" nunca
// se rompe por culpa del horario nocturno.
export function pushPastAcceptBlackoutWindow(
  dueAt: Date,
  country: string | null | undefined,
  swipedAt?: Date
): Date {
  if (!swipedAt) {
    let candidate = dueAt;
    for (
      let nudges = 0;
      nudges < MAX_BLACKOUT_NUDGES &&
      isWithinHourWindow(getHourInCountry(country, candidate), ...MATCH_ACCEPT_BLACKOUT_WINDOW);
      nudges++
    ) {
      candidate = new Date(candidate.getTime() + BLACKOUT_NUDGE_STEP_MS);
    }
    return candidate;
  }

  if (!isWithinHourWindow(getHourInCountry(country, dueAt), ...MATCH_ACCEPT_BLACKOUT_WINDOW)) return dueAt;

  const latest = new Date(swipedAt.getTime() + FEATURED_MATCH_DELAY_RANGE_MS[1]);

  let forward = dueAt;
  for (let nudges = 0; nudges < MAX_BLACKOUT_NUDGES; nudges++) {
    const next = new Date(forward.getTime() + BLACKOUT_NUDGE_STEP_MS);
    if (next > latest) break;
    forward = next;
    if (!isWithinHourWindow(getHourInCountry(country, forward), ...MATCH_ACCEPT_BLACKOUT_WINDOW)) return forward;
  }

  // Empujar hacia adelante no alcanzó a salir de la franja sin pasarse del
  // techo — se intenta hacia atrás, nunca antes del swipe mismo.
  let backward = dueAt;
  for (let nudges = 0; nudges < MAX_BLACKOUT_NUDGES; nudges++) {
    const next = new Date(backward.getTime() - BLACKOUT_NUDGE_STEP_MS);
    if (next < swipedAt) break;
    backward = next;
    if (!isWithinHourWindow(getHourInCountry(country, backward), ...MATCH_ACCEPT_BLACKOUT_WINDOW)) return backward;
  }

  // Caso extremo (el like llegó de madrugada y ni 3h hacia adelante ni
  // retroceder hasta el swipe alcanzan para salir de la franja): se
  // prioriza el techo de 3 horas por encima del horario acá.
  return dueAt > latest ? latest : dueAt;
}

const router = Router();

router.post(
  "/",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { toUserId, action } = swipeSchema.parse(req.body);
    const fromUserId = req.userId as string;

    if (fromUserId === toUserId) throw new HttpError(400, "Cannot swipe on yourself");

    // Movido antes del branch LIKE/PASS: un PASS a la destacada también
    // necesita saber que es NPC (para el aviso retroactivo de abajo).
    const toUser = await prisma.user.findUnique({
      where: { id: toUserId },
      select: {
        isNpc: true,
        npcProfile: { select: { matchBehavior: true } },
        profile: { select: { country: true } },
      },
    });

    if (action !== "LIKE") {
      await prisma.swipe.upsert({
        where: { fromUserId_toUserId: { fromUserId, toUserId } },
        create: { fromUserId, toUserId, action },
        update: { action },
      });

      if (toUser?.isNpc && toUser.npcProfile?.matchBehavior === "FEATURED_MATCH") {
        // Mismo mecanismo de espera que su respuesta normal (cola + scheduler)
        // para que se sienta como que el sistema recién "se entera", no como
        // un bot avisando en el mismo segundo del rechazo.
        const dueAt = new Date(Date.now() + randomDelayMs(MISSED_LIKE_NOTIFY_DELAY_RANGE_MS));
        await prisma.npcSwipeQueue.upsert({
          where: { npcUserId_realUserId: { npcUserId: toUserId, realUserId: fromUserId } },
          create: { npcUserId: toUserId, realUserId: fromUserId, action: "NOTIFY_REGRET", dueAt },
          update: {}, // ya había una fila encolada (ej. un like previo aún sin resolver) — no la pisa
        });
      } else if (!toUser?.isNpc) {
        // Mismo aviso, pero entre personas reales: si a quien acabas de
        // rechazar ya te había dado like (ej. estaba en "Te dieron Like" y
        // lo rechazaste desde Descubrir sin verlo ahí), es instantáneo — acá
        // no hay ningún personaje "decidiendo" nada, es un hecho que ya
        // había pasado antes de este swipe.
        const reverseLikeAlready = await prisma.swipe.findUnique({
          where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: fromUserId } },
        });
        if (reverseLikeAlready?.action === "LIKE") {
          const rejectedProfile = await prisma.profile.findUnique({
            where: { userId: toUserId },
            select: { name: true },
          });
          void createNotification({
            userId: fromUserId,
            type: "MISSED_LIKE",
            template: {
              key: "missedLike",
              variant: rejectedProfile?.name ? "default" : "generic",
              params: rejectedProfile?.name ? { name: rejectedProfile.name } : {},
            },
            linkPath: `/discover/${toUserId}`,
          });
        }
      }

      return res.json({ matched: false });
    }

    if (toUser?.isNpc) {
      // Un bot nunca reciproca al instante — registro mi like y encolo su
      // "respuesta" para más tarde (npcSwipeScheduler.ts la resuelve de
      // verdad). Sin notificación de "le gustas a alguien": un bot no la
      // necesita, y mostrarla sería una pista de que del otro lado no hay
      // nadie leyendo nada todavía.
      await prisma.swipe.upsert({
        where: { fromUserId_toUserId: { fromUserId, toUserId } },
        create: { fromUserId, toUserId, action },
        update: { action },
      });

      // Un NPC sin fila npcProfile (no debería pasar — se crean juntos en
      // POST /admin/npcs — pero por defensa) no encola nada: ni match ni
      // rechazo, se queda como un like sin respuesta, igual que si nunca
      // hubiera existido este bloque.
      if (toUser.npcProfile) {
        const isFeatured = toUser.npcProfile.matchBehavior === "FEATURED_MATCH";
        const swipedAt = new Date();
        const baseDueAt = new Date(
          swipedAt.getTime() +
            randomDelayMs(isFeatured ? FEATURED_MATCH_DELAY_RANGE_MS : DECORATIVE_REJECT_DELAY_RANGE_MS)
        );
        // Solo el match destacado necesita verse "creíble" hora a hora — un
        // rechazo decorativo no tiene ese mismo peso narrativo. Se pasa
        // swipedAt para que el empujón nunca rompa el techo de 3 horas.
        const dueAt = isFeatured
          ? pushPastAcceptBlackoutWindow(baseDueAt, toUser.profile?.country, swipedAt)
          : baseDueAt;

        await prisma.npcSwipeQueue.upsert({
          where: { npcUserId_realUserId: { npcUserId: toUserId, realUserId: fromUserId } },
          create: {
            npcUserId: toUserId,
            realUserId: fromUserId,
            action: isFeatured ? "LIKE" : "PASS",
            dueAt,
          },
          update: {}, // ya estaba encolado (ej. re-like tras un pass) — no reiniciar la espera
        });
      }

      return res.json({ matched: false });
    }

    const reverseLike = await prisma.swipe.findUnique({
      where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: fromUserId } },
    });
    const willMatch = reverseLike?.action === "LIKE";

    if (!willMatch) {
      await prisma.swipe.upsert({
        where: { fromUserId_toUserId: { fromUserId, toUserId } },
        create: { fromUserId, toUserId, action },
        update: { action },
      });

      const fromProfile = await prisma.profile.findUnique({
        where: { userId: fromUserId },
        select: { name: true },
      });
      void createNotification({
        userId: toUserId,
        type: "LIKE",
        template: {
          key: "like",
          variant: fromProfile?.name ? "default" : "generic",
          params: fromProfile?.name ? { name: fromProfile.name } : {},
        },
        linkPath: `/discover/${fromUserId}`,
      });
      return res.json({ matched: false });
    }

    const [userAId, userBId] = [fromUserId, toUserId].sort();

    // Mi swipe, el bloqueo de fila, y la activación del match van en una sola
    // transacción interactiva (no la forma en array de antes, que no permite
    // leer entre escrituras). El SELECT ... FOR UPDATE bloquea la fila del
    // match (si ya existe, ej. PENDING por un mensaje previo al match) hasta
    // que esta transacción termine — así, si alguien responde ese mensaje
    // desde el chat casi al mismo tiempo (ver activatePendingMatchIfMutual en
    // chat.gateway.ts, que hace el mismo bloqueo), el segundo camino espera a
    // que el primero termine de commitear antes de poder leer el estado, en
    // vez de que los dos lean "PENDING" antes de que cualquiera escriba —
    // eso era lo que permitía la notificación de match duplicada.
    const [, { match, wasAlreadyActive }] = await prisma.$transaction(async (tx) => {
      const swipe = await tx.swipe.upsert({
        where: { fromUserId_toUserId: { fromUserId, toUserId } },
        create: { fromUserId, toUserId, action },
        update: { action },
      });

      const locked = await tx.$queryRaw<{ status: string }[]>`
        SELECT status FROM "Match" WHERE "userAId" = ${userAId} AND "userBId" = ${userBId} FOR UPDATE
      `;
      const wasAlreadyActive = locked[0]?.status === "ACTIVE";

      // El reverseLike check de arriba ya garantiza que el like es mutuo acá, así que si
      // existía un Match PENDING (de un mensaje previo al match, ver likes.router.ts /
      // message-request) se sube a ACTIVE en vez de dejarlo pegado — sin esto, alguien podía
      // darle like de vuelta al remitente desde "Te dieron Like" (ese Swipe ya existe: el
      // remitente tuvo que darte like primero para poder escribirte) y el match nunca se
      // activaba porque este upsert no tocaba `status`.
      const match = await tx.match.upsert({
        where: { userAId_userBId: { userAId, userBId } },
        create: { userAId, userBId },
        update: { status: "ACTIVE" },
      });

      return [swipe, { match, wasAlreadyActive }] as const;
    });

    // wasAlreadyActive => el otro lado (chat.gateway.ts) ya emitió match:new y creó
    // las notificaciones para ambos hace un instante — repetirlo acá sería el
    // duplicado que se está evitando. La respuesta HTTP de ESTA petición sí sigue
    // llevando el match completo: quien acaba de hacer swipe merece ver el "¡es un
    // match!" en su propia pantalla sin importar por cuál camino se activó.
    if (!wasAlreadyActive) {
      await notifyMatchActivated(match);
    }

    return res.json({ matched: true, match: await buildMatchPayload(match, fromUserId) });
  })
);

export default router;
