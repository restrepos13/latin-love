import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";

const router = Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const interests = await prisma.interest.findMany({
      orderBy: { label: "asc" },
      select: { id: true, label: true },
    });
    res.json(interests);
  })
);

export default router;
