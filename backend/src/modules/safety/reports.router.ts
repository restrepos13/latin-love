import { Router } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { HttpError } from "../../middleware/errorHandler";

const reportSchema = z.object({
  targetUserId: z.string().min(1),
  reason: z.string().min(1),
});

// Report no tiene una restricción @@unique como Swipe/Block a propósito — alguien
// puede legítimamente necesitar reportar a la misma persona más de una vez por
// incidentes distintos con el tiempo. Lo que sí faltaba era CUALQUIER límite: sin
// esto, una sola cuenta podía crear reportes idénticos sin parar contra el mismo
// objetivo. Se limita por usuario autenticado (no por IP, que es el default de
// express-rate-limit) para que no sea tan fácil de esquivar.
const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

const router = Router();

router.post(
  "/",
  requireAuth,
  reportLimiter,
  asyncHandler(async (req, res) => {
    const { targetUserId, reason } = reportSchema.parse(req.body);
    const reporterId = req.userId as string;

    if (reporterId === targetUserId) throw new HttpError(400, "Cannot report yourself");

    const report = await prisma.report.create({
      data: { reporterId, targetUserId, reason },
    });

    res.status(201).json(report);
  })
);

export default router;
