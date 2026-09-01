import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { findParticipantMatch } from "../chat/chat.gateway";
import { createMatcher, type ProfileWithInterests } from "../discovery/discovery.router";
import { analyzeFlechazo, expandTip, improveProfile, suggestOpeners, type SharedSignals } from "../../lib/cupidoIa";
import { expandTipRequestSchema } from "./cupidoIa.schemas";

const router = Router();

async function loadOwnProfileOrThrow(userId: string): Promise<ProfileWithInterests> {
  const profile = await prisma.profile.findUnique({ where: { userId }, include: { interests: true } });
  if (!profile) throw new HttpError(400, "Complete your profile before continuing");
  return profile;
}

function buildSharedSignals(
  matcher: ReturnType<typeof createMatcher>,
  candidateProfile: ProfileWithInterests
): SharedSignals {
  return {
    interests: matcher.sharedInterests(candidateProfile),
    intentions: matcher.sharedIntentions(candidateProfile),
    languages: matcher.sharedLanguages(candidateProfile),
  };
}

// "Analiza un flechazo"/"Iniciar conversación" necesitan un match YA
// EXISTENTE (PENDING o ACTIVE, no unmatched) — reusa el mismo chequeo que
// chat.gateway.ts exige para mandar un mensaje real, en vez de re-escribirlo
// una cuarta vez. 404 (no 403) para no confirmarle a quien no es participante
// que el matchId existe — mismo criterio que chat.router.ts.
async function loadMatchParticipantsOrThrow(matchId: string, userId: string) {
  const match = await findParticipantMatch(matchId, userId);
  if (!match) throw new HttpError(404, "Match not found");

  const otherUserId = match.userAId === userId ? match.userBId : match.userAId;

  const [myProfile, matchProfile] = await Promise.all([
    loadOwnProfileOrThrow(userId),
    prisma.profile.findUnique({ where: { userId: otherUserId }, include: { interests: true } }),
  ]);
  // No debería pasar en la práctica (todo participante de un match tiene
  // Profile), pero un match no dice nada sobre si el otro perfil sigue
  // completo — defensivo, mismo 404 que "no hay match" en vez de un 500.
  if (!matchProfile) throw new HttpError(404, "Match not found");

  return { myProfile, matchProfile };
}

const BEDROCK_UNAVAILABLE_MESSAGE = "Cupido IA no está disponible en este momento, intenta de nuevo más tarde.";

// "Dame otra opción" manda los tips ya vistos para que el próximo set sea
// realmente distinto — repetido en la URL (?previousTip=a&previousTip=b) en
// vez de un solo string, para no depender de un separador que un tip real
// podría contener.
const previousTipsQuerySchema = z.object({
  previousTip: z.union([z.string(), z.array(z.string())]).optional(),
});
function parsePreviousTips(query: unknown): string[] {
  const { previousTip } = previousTipsQuerySchema.parse(query);
  if (!previousTip) return [];
  return Array.isArray(previousTip) ? previousTip : [previousTip];
}

router.get(
  "/flechazo/:matchId",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const { myProfile, matchProfile } = await loadMatchParticipantsOrThrow(req.params.matchId, userId);

    const matcher = createMatcher(myProfile);
    const sharedSignals = buildSharedSignals(matcher, matchProfile);
    const previousTips = parsePreviousTips(req.query);

    const result = await analyzeFlechazo(myProfile, matchProfile, sharedSignals, previousTips);
    if (!result) throw new HttpError(503, BEDROCK_UNAVAILABLE_MESSAGE);

    res.json(result);
  })
);

router.get(
  "/openers/:matchId",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const { myProfile, matchProfile } = await loadMatchParticipantsOrThrow(req.params.matchId, userId);

    const matcher = createMatcher(myProfile);
    const sharedSignals = buildSharedSignals(matcher, matchProfile);
    const previousTips = parsePreviousTips(req.query);

    const result = await suggestOpeners(myProfile, matchProfile, sharedSignals, previousTips);
    if (!result) throw new HttpError(503, BEDROCK_UNAVAILABLE_MESSAGE);

    res.json(result);
  })
);

router.get(
  "/profile-tips",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const myProfile = await loadOwnProfileOrThrow(req.userId as string);
    const previousTips = parsePreviousTips(req.query);

    const result = await improveProfile(myProfile, previousTips);
    if (!result) throw new HttpError(503, BEDROCK_UNAVAILABLE_MESSAGE);

    res.json(result);
  })
);

router.post(
  "/expand-tip",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { tip, context } = expandTipRequestSchema.parse(req.body);

    const text = await expandTip(tip, context ?? "");
    if (text == null) throw new HttpError(503, BEDROCK_UNAVAILABLE_MESSAGE);

    res.json({ text });
  })
);

export default router;
