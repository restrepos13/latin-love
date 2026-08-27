import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { emitToUser } from "../../realtime/socket";
import { createNotification } from "../notifications/notifications.service";
import { toPublicPhotoUrl } from "../profile/storage";

const swipeSchema = z.object({
  toUserId: z.string().min(1),
  action: z.enum(["LIKE", "PASS"]),
});

const router = Router();

router.post(
  "/",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { toUserId, action } = swipeSchema.parse(req.body);
    const fromUserId = req.userId as string;

    if (fromUserId === toUserId) throw new HttpError(400, "Cannot swipe on yourself");

    if (action !== "LIKE") {
      await prisma.swipe.upsert({
        where: { fromUserId_toUserId: { fromUserId, toUserId } },
        create: { fromUserId, toUserId, action },
        update: { action },
      });
      return res.json({ matched: false });
    }

    const toUser = await prisma.user.findUnique({ where: { id: toUserId }, select: { isNpc: true } });
    if (toUser?.isNpc) {
      // Los NPCs siempre reciprocan un LIKE — se asegura esa fila antes de leerla,
      // no se toca mi propio swipe todavía (ver por qué abajo).
      await prisma.swipe.upsert({
        where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: fromUserId } },
        create: { fromUserId: toUserId, toUserId: fromUserId, action: "LIKE" },
        update: { action: "LIKE" },
      });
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
        title: "Le gustas a alguien",
        body: fromProfile?.name ? `${fromProfile.name} te dio like.` : "Alguien te dio like.",
        linkPath: `/discover/${fromUserId}`,
      });
      return res.json({ matched: false });
    }

    const [userAId, userBId] = [fromUserId, toUserId].sort();

    // Se lee el estado ANTES de escribir para no repetir el aviso de match si este
    // mismo match ya se activó por el otro lado (alguien respondiendo un mensaje
    // previo al match casi al mismo tiempo, ver chat.gateway.ts) — no cierra la
    // carrera del todo, pero la reduce a una ventana de milisegundos en vez de
    // "siempre pasa cuando dos personas interactúan con la misma conexión a la vez".
    const existingMatch = await prisma.match.findUnique({ where: { userAId_userBId: { userAId, userBId } } });
    const wasAlreadyActive = existingMatch?.status === "ACTIVE";

    // Mi swipe y la activación del match van en una sola transacción: si la conexión
    // se cae entre las dos escrituras, ninguna de las dos queda a medias — antes, mi
    // like podía quedar guardado sin que el match se creara nunca si fallaba justo
    // después del primer upsert, sin ninguna forma fácil de recuperarlo.
    //
    // El reverseLike check de arriba ya garantiza que el like es mutuo acá, así que si
    // existía un Match PENDING (de un mensaje previo al match, ver likes.router.ts /
    // message-request) se sube a ACTIVE en vez de dejarlo pegado — sin esto, alguien podía
    // darle like de vuelta al remitente desde "Te dieron Like" (ese Swipe ya existe: el
    // remitente tuvo que darte like primero para poder escribirte) y el match nunca se
    // activaba porque este upsert no tocaba `status`.
    const [, match] = await prisma.$transaction([
      prisma.swipe.upsert({
        where: { fromUserId_toUserId: { fromUserId, toUserId } },
        create: { fromUserId, toUserId, action },
        update: { action },
      }),
      prisma.match.upsert({
        where: { userAId_userBId: { userAId, userBId } },
        create: { userAId, userBId },
        update: { status: "ACTIVE" },
      }),
    ]);

    const [userA, userB] = await Promise.all([
      prisma.user.findUnique({
        where: { id: match.userAId },
        include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } },
      }),
      prisma.user.findUnique({
        where: { id: match.userBId },
        include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } },
      }),
    ]);

    async function matchPayloadFor(userId: string) {
      const other = match.userAId === userId ? userB : userA;
      const rawPhotoUrl = other?.photos[0]?.url ?? null;
      return {
        id: match.id,
        status: match.status,
        otherUser: {
          id: other?.id,
          name: other?.profile?.name ?? null,
          photoUrl: rawPhotoUrl ? await toPublicPhotoUrl(rawPhotoUrl) : null,
        },
      };
    }

    // wasAlreadyActive => el otro lado (chat.gateway.ts) ya emitió match:new y creó
    // las notificaciones para ambos hace un instante — repetirlo acá sería el
    // duplicado que se está evitando. La respuesta HTTP de ESTA petición sí sigue
    // llevando el match completo: quien acaba de hacer swipe merece ver el "¡es un
    // match!" en su propia pantalla sin importar por cuál camino se activó.
    if (!wasAlreadyActive) {
      emitToUser(fromUserId, "match:new", { match: await matchPayloadFor(fromUserId) });
      emitToUser(toUserId, "match:new", { match: await matchPayloadFor(toUserId) });

      for (const userId of [fromUserId, toUserId]) {
        const otherName = (await matchPayloadFor(userId)).otherUser.name ?? "alguien";
        void createNotification({
          userId,
          type: "MATCH",
          title: "¡Nuevo match!",
          body: `Hiciste match con ${otherName}.`,
          linkPath: `/matches/${match.id}`,
        });
      }
    }

    return res.json({ matched: true, match: await matchPayloadFor(fromUserId) });
  })
);

export default router;
