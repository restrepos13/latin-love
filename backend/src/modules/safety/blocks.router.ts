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

export default router;
