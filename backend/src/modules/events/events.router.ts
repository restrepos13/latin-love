import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";

const router = Router();

router.get(
  "/next",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (_req, res) => {
    const event = await prisma.event.findFirst({
      where: { active: true, startsAt: { gte: new Date() } },
      orderBy: { startsAt: "asc" },
    });
    res.json(event ?? null);
  })
);

export default router;
