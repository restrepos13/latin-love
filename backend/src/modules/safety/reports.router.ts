import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { HttpError } from "../../middleware/errorHandler";

const reportSchema = z.object({
  targetUserId: z.string().min(1),
  reason: z.string().min(1),
});

const router = Router();

router.post(
  "/",
  requireAuth,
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
