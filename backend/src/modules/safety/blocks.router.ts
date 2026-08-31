import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { HttpError } from "../../middleware/errorHandler";

const blockSchema = z.object({
  blockedUserId: z.string().min(1),
});

const router = Router();

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { blockedUserId } = blockSchema.parse(req.body);
    const userId = req.userId as string;

    if (userId === blockedUserId) throw new HttpError(400, "Cannot block yourself");

    const block = await prisma.block.upsert({
      where: { userId_blockedUserId: { userId, blockedUserId } },
      create: { userId, blockedUserId },
      update: {},
    });

    res.status(201).json(block);
  })
);

// Lista para "Seguridad y verificación". Sin esto, bloquear era irreversible
// desde la interfaz: no había ninguna pantalla donde ver a quién bloqueaste ni
// forma de deshacerlo.
router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;

    const blocks = await prisma.block.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { blockedUser: { select: { profile: { select: { name: true } } } } },
    });

    res.json(
      blocks.map((block) => ({
        blockedUserId: block.blockedUserId,
        // Puede no haber perfil (cuenta a medio crear) — se muestra igual para
        // que el bloqueo siga siendo reversible desde la interfaz.
        name: block.blockedUser.profile?.name ?? "Usuario",
        createdAt: block.createdAt,
      }))
    );
  })
);

// Desbloquear. Es idempotente a propósito (deleteMany, no delete): reintentar
// desde una pantalla con datos viejos no debe dar un 500 por "no existe".
router.delete(
  "/:blockedUserId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;

    await prisma.block.deleteMany({
      where: { userId, blockedUserId: req.params.blockedUserId },
    });

    res.status(204).send();
  })
);

export default router;
