import { Router } from "express";
import { z } from "zod";
import type { User, Profile, NpcProfile, Interest } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { npcProfileSchema } from "./npc.schemas";

const router = Router();

type NpcUserFull = User & {
  profile: (Profile & { interests: Interest[] }) | null;
  npcProfile: NpcProfile | null;
};

// Combining diacritical marks (U+0300–U+036F), built from code points so the
// source file has no raw combining characters sitting in it.
const COMBINING_MARKS = new RegExp(
  `[${String.fromCharCode(0x0300)}-${String.fromCharCode(0x036f)}]`,
  "g"
);

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(COMBINING_MARKS, "");
}

function generateNpcEmail(name: string): string {
  const slug =
    stripDiacritics(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "npc";
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${slug}-${suffix}@latinlove.internal`;
}

function toNpcDetail(npcUser: NpcUserFull) {
  return {
    id: npcUser.id,
    email: npcUser.email,
    createdAt: npcUser.createdAt,
    name: npcUser.profile?.name ?? "",
    birthdate: npcUser.profile?.birthdate ?? null,
    gender: npcUser.profile?.gender ?? "FEMALE",
    bio: npcUser.profile?.bio ?? "",
    country: npcUser.profile?.country ?? "",
    city: npcUser.profile?.city ?? "",
    interestIds: npcUser.profile?.interests.map((interest) => interest.id) ?? [],
    customTags: npcUser.profile?.customTags ?? [],
    archetype: npcUser.npcProfile?.archetype ?? "",
    personality: npcUser.npcProfile?.personality ?? "",
    backstory: npcUser.npcProfile?.backstory ?? "",
    motivation: npcUser.npcProfile?.motivation ?? "",
    secrets: npcUser.npcProfile?.secrets ?? "",
    systemPrompt: npcUser.npcProfile?.systemPrompt ?? "",
    replyDelayMinMs: npcUser.npcProfile?.replyDelayMinMs ?? 2000,
    replyDelayMaxMs: npcUser.npcProfile?.replyDelayMaxMs ?? 6000,
    active: npcUser.npcProfile?.active ?? true,
    updatedAt: npcUser.npcProfile?.updatedAt ?? null,
  };
}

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
          archetype: npcUser.npcProfile?.archetype ?? null,
          active: npcUser.npcProfile?.active ?? true,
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
  "/npcs/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const npcUser = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: { profile: { include: { interests: true } }, npcProfile: true },
    });
    if (!npcUser || !npcUser.isNpc) throw new HttpError(404, "Personaje no encontrado");
    res.json(toNpcDetail(npcUser));
  })
);

router.get(
  "/npcs/:id/metrics",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const npcId = req.params.id;
    const npcUser = await prisma.user.findUnique({ where: { id: npcId } });
    if (!npcUser || !npcUser.isNpc) throw new HttpError(404, "Personaje no encontrado");

    const matches = await prisma.match.findMany({
      where: { OR: [{ userAId: npcId }, { userBId: npcId }] },
      select: { id: true, status: true, unmatchedAt: true },
    });
    const matchIds = matches.map((match) => match.id);

    const [messagesSent, messagesReceived, likesReceived, lastMessage, allMessages] = await Promise.all([
      prisma.message.count({ where: { senderId: npcId } }),
      prisma.message.count({ where: { matchId: { in: matchIds }, senderId: { not: npcId } } }),
      prisma.swipe.count({ where: { toUserId: npcId, action: "LIKE" } }),
      prisma.message.findFirst({
        where: { senderId: npcId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      prisma.message.findMany({
        where: { matchId: { in: matchIds } },
        orderBy: { createdAt: "asc" },
        select: { matchId: true, senderId: true, createdAt: true },
      }),
    ]);

    // Latencia real de respuesta: para cada mensaje del NPC, se busca el mensaje
    // inmediatamente anterior en el mismo match — si ese anterior es del humano,
    // la diferencia de tiempo es una respuesta real medida (no el delay configurado).
    const latenciesMs: number[] = [];
    const previousByMatch = new Map<string, { senderId: string; createdAt: Date }>();
    for (const message of allMessages) {
      const previous = previousByMatch.get(message.matchId);
      if (previous && previous.senderId !== npcId && message.senderId === npcId) {
        latenciesMs.push(message.createdAt.getTime() - previous.createdAt.getTime());
      }
      previousByMatch.set(message.matchId, { senderId: message.senderId, createdAt: message.createdAt });
    }
    const avgReplyLatencyMs = latenciesMs.length
      ? Math.round(latenciesMs.reduce((sum, ms) => sum + ms, 0) / latenciesMs.length)
      : null;

    res.json({
      matchesTotal: matches.filter((match) => !match.unmatchedAt).length,
      matchesActive: matches.filter((match) => !match.unmatchedAt && match.status === "ACTIVE").length,
      matchesPending: matches.filter((match) => !match.unmatchedAt && match.status === "PENDING").length,
      messagesSent,
      messagesReceived,
      likesReceived,
      avgReplyLatencyMs,
      lastActiveAt: lastMessage?.createdAt ?? null,
    });
  })
);

router.post(
  "/npcs",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const input = npcProfileSchema.parse(req.body);

    const npcUser = await prisma.user.create({
      data: {
        email: generateNpcEmail(input.name),
        emailVerified: true,
        isNpc: true,
        profile: {
          create: {
            name: input.name,
            birthdate: input.birthdate,
            gender: input.gender,
            bio: input.bio,
            country: input.country,
            city: input.city,
            preferredGenders: [],
            customTags: input.customTags,
            interests: { connect: input.interestIds.map((id) => ({ id })) },
          },
        },
        npcProfile: {
          create: {
            archetype: input.archetype,
            personality: input.personality,
            backstory: input.backstory,
            motivation: input.motivation,
            secrets: input.secrets,
            systemPrompt: input.systemPrompt,
            replyDelayMinMs: input.replyDelayMinMs,
            replyDelayMaxMs: input.replyDelayMaxMs,
            active: input.active,
          },
        },
      },
      include: { profile: { include: { interests: true } }, npcProfile: true },
    });

    res.status(201).json(toNpcDetail(npcUser));
  })
);

router.put(
  "/npcs/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing || !existing.isNpc) throw new HttpError(404, "Personaje no encontrado");

    const input = npcProfileSchema.parse(req.body);

    await prisma.$transaction([
      prisma.profile.update({
        where: { userId: existing.id },
        data: {
          name: input.name,
          birthdate: input.birthdate,
          gender: input.gender,
          bio: input.bio,
          country: input.country,
          city: input.city,
          customTags: input.customTags,
          interests: { set: input.interestIds.map((id) => ({ id })) },
        },
      }),
      prisma.npcProfile.update({
        where: { userId: existing.id },
        data: {
          archetype: input.archetype,
          personality: input.personality,
          backstory: input.backstory,
          motivation: input.motivation,
          secrets: input.secrets,
          systemPrompt: input.systemPrompt,
          replyDelayMinMs: input.replyDelayMinMs,
          replyDelayMaxMs: input.replyDelayMaxMs,
          active: input.active,
        },
      }),
    ]);

    const npcUser = await prisma.user.findUniqueOrThrow({
      where: { id: existing.id },
      include: { profile: { include: { interests: true } }, npcProfile: true },
    });

    res.json(toNpcDetail(npcUser));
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
