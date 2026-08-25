import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";

const router = Router();

router.get(
  "/reports",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (_req, res) => {
    const reports = await prisma.report.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        reporter: { select: { id: true, email: true } },
        targetUser: { select: { id: true, email: true, suspendedAt: true } },
      },
    });
    res.json(reports);
  })
);

router.post(
  "/reports/:id/resolve",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const report = await prisma.report.update({
      where: { id: req.params.id },
      data: { status: "REVIEWED" },
    });
    res.json(report);
  })
);

router.post(
  "/users/:id/suspend",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { suspendedAt: new Date() },
    });
    res.json({ id: user.id, email: user.email, suspendedAt: user.suspendedAt });
  })
);

router.get(
  "/npcs",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const npcUsers = await prisma.user.findMany({
      where: { isNpc: true },
      include: { profile: true, npcProfile: true },
      orderBy: { createdAt: "asc" },
    });

    const isDev = req.userRole === "DEV";

    const npcs = await Promise.all(
      npcUsers.map(async (npcUser) => {
        const messageCount = await prisma.message.count({ where: { senderId: npcUser.id } });
        const lastMessage = await prisma.message.findFirst({
          where: { senderId: npcUser.id },
          orderBy: { createdAt: "desc" },
          select: { createdAt: true },
        });

        return {
          id: npcUser.id,
          email: npcUser.email,
          name: npcUser.profile?.name ?? null,
          createdAt: npcUser.createdAt,
          messageCount,
          lastActiveAt: lastMessage?.createdAt ?? null,
          ...(isDev && {
            systemPrompt: npcUser.npcProfile?.systemPrompt,
            replyDelayMinMs: npcUser.npcProfile?.replyDelayMinMs,
            replyDelayMaxMs: npcUser.npcProfile?.replyDelayMaxMs,
          }),
        };
      })
    );

    res.json(npcs);
  })
);

router.get(
  "/banned-words",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (_req, res) => {
    const bannedWords = await prisma.bannedWord.findMany({ orderBy: { term: "asc" } });
    res.json(bannedWords);
  })
);

router.post(
  "/banned-words",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { term } = z.object({ term: z.string().trim().min(1).max(50) }).parse(req.body);
    const existing = await prisma.bannedWord.findUnique({ where: { term } });
    if (existing) throw new HttpError(409, "Term already banned");
    const bannedWord = await prisma.bannedWord.create({ data: { term } });
    res.status(201).json(bannedWord);
  })
);

router.delete(
  "/banned-words/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    await prisma.bannedWord.delete({ where: { id: req.params.id } });
    res.status(204).send();
  })
);

export default router;
