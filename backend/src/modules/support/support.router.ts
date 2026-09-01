import { Router } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";

const router = Router();

const sendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

// "Modo de asistencia" en Seguridad y verificación — un chat directo con el
// equipo, no con soporte de otros usuarios. Se crea al primer mensaje, nunca
// antes: abrir la pantalla no debe generar un hilo vacío.
router.get(
  "/thread",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const thread = await prisma.supportThread.findUnique({
      where: { userId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    res.json(thread ?? { id: null, status: "OPEN", messages: [] });
  })
);

router.post(
  "/thread/messages",
  requireAuth,
  sendLimiter,
  asyncHandler(async (req, res) => {
    const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
    const userId = req.userId as string;

    // Si ya estaba resuelto y la persona vuelve a escribir, se reabre — un
    // hilo resuelto no debe tragarse un mensaje nuevo en silencio.
    const thread = await prisma.supportThread.upsert({
      where: { userId },
      create: { userId },
      update: { status: "OPEN" },
    });

    const message = await prisma.supportMessage.create({
      data: { threadId: thread.id, fromUser: true, body },
    });
    await prisma.supportThread.update({ where: { id: thread.id }, data: { updatedAt: new Date() } });

    res.status(201).json(message);
  })
);

export default router;
