import { Router } from "express";
import { z } from "zod";
import type { Interest, Profile, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { distanceKm } from "../../lib/geo";
import { resolvePhotos } from "../profile/storage";

const BATCH_SIZE = 10;
const CANDIDATE_POOL_SIZE = 100;

function yearsAgo(years: number): Date {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date;
}

function ageFromBirthdate(birthdate: Date): number {
  const diff = Date.now() - birthdate.getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

export type Affinity = "LOW" | "MEDIUM" | "HIGH";

export function affinityFromScore(score: number): Affinity {
  return score >= 3 ? "HIGH" : score >= 1 ? "MEDIUM" : "LOW";
}

export type ProfileWithInterests = Profile & { interests: Interest[] };
type ProfileLike = ProfileWithInterests | null | undefined;

// Ligado a myProfile una sola vez por request — reusado por /next, /:userId, y por
// backend/src/modules/likes/likes.router.ts (recibidos/enviados).
export function createMatcher(myProfile: ProfileWithInterests) {
  const myInterestIds = new Set(myProfile.interests.map((interest) => interest.id));
  const myCustomTags = new Set(myProfile.customTags.map((tag) => tag.toLowerCase()));
  const myIntentions = new Set(myProfile.intentions);
  const myLanguages = new Set(
    [myProfile.primaryLanguage, ...myProfile.otherLanguages].filter(
      (lang): lang is string => Boolean(lang)
    )
  );

  function sharedInterests(profile: ProfileLike): string[] {
    if (!profile) return [];
    const fromCatalog = profile.interests
      .filter((interest) => myInterestIds.has(interest.id))
      .map((interest) => interest.label);
    const fromCustomTags = profile.customTags.filter((tag) => myCustomTags.has(tag.toLowerCase()));
    return [...fromCatalog, ...fromCustomTags];
  }

  function sharedIntentions(profile: ProfileLike) {
    return (profile?.intentions ?? []).filter((intention) => myIntentions.has(intention));
  }

  function sharedLanguages(profile: ProfileLike): string[] {
    const theirs = [profile?.primaryLanguage, ...(profile?.otherLanguages ?? [])].filter(
      (lang): lang is string => Boolean(lang)
    );
    return theirs.filter((lang) => myLanguages.has(lang));
  }

  return { sharedInterests, sharedIntentions, sharedLanguages };
}

const router = Router();

router.get(
  "/next",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;

    const myProfile = await prisma.profile.findUnique({
      where: { userId },
      include: { interests: true },
    });
    if (!myProfile) throw new HttpError(400, "Complete your profile before browsing");

    const matcher = createMatcher(myProfile);

    const swiped = await prisma.swipe.findMany({
      where: { fromUserId: userId },
      select: { toUserId: true },
    });
    const blocks = await prisma.block.findMany({
      where: { OR: [{ userId }, { blockedUserId: userId }] },
      select: { userId: true, blockedUserId: true },
    });

    const excludedIds = new Set<string>([
      userId,
      ...swiped.map((s) => s.toUserId),
      ...blocks.map((b) => (b.userId === userId ? b.blockedUserId : b.userId)),
    ]);

    const candidates = await prisma.user.findMany({
      where: {
        id: { notIn: Array.from(excludedIds) },
        // Un NPC marcado inactivo desde el panel de dev no debe aparecer en el
        // descubrimiento de nadie más, aunque su perfil siga existiendo.
        AND: [
          { OR: [{ isNpc: false }, { npcProfile: { active: true } }] },
          // emailVerified vive en User, no en Profile — por eso el filtro de
          // "Filtros avanzados" > "Mostrar solo perfiles verificados" se aplica
          // acá y no dentro del bloque profile.is de abajo.
          ...(myProfile.requireVerifiedMatches ? [{ emailVerified: true }] : []),
          {
            // El bot FEATURED_MATCH debe llegarle a TODOS los usuarios reales
            // sin importar su preferencia de género/edad — es "el único con
            // el que todos terminan hablando", no un candidato más sujeto a
            // las mismas reglas de afinidad romántica.
            OR: [
              {
                profile: {
                  is: {
                    gender: myProfile.preferredGenders.length
                      ? { in: myProfile.preferredGenders as ("MALE" | "FEMALE" | "OTHER")[] }
                      : undefined,
                    birthdate: {
                      gte: yearsAgo(myProfile.maxAge),
                      lte: yearsAgo(myProfile.minAge),
                    },
                  },
                },
              },
              { npcProfile: { matchBehavior: "FEATURED_MATCH" } },
            ],
          },
        ],
      },
      include: {
        profile: { include: { interests: true } },
        photos: { orderBy: { order: "asc" } },
        npcProfile: { select: { matchBehavior: true } },
      },
      take: CANDIDATE_POOL_SIZE,
    });

    const myLat = myProfile.lat;
    const myLng = myProfile.lng;
    const hasOwnLocation = myLat != null && myLng != null;

    function distanceToCandidate(candidate: (typeof candidates)[number]): number | undefined {
      if (myLat == null || myLng == null || candidate.profile?.lat == null || candidate.profile?.lng == null) {
        return undefined;
      }
      return distanceKm(myLat, myLng, candidate.profile.lat, candidate.profile.lng);
    }

    function isFeatured(candidate: (typeof candidates)[number]): boolean {
      return candidate.npcProfile?.matchBehavior === "FEATURED_MATCH";
    }

    // El bot destacado tampoco se filtra por distancia — es una conversación,
    // no un plan presencial, y el punto es que le llegue a todo el mundo.
    const withinDistance = hasOwnLocation
      ? candidates.filter((candidate) => {
          if (isFeatured(candidate)) return true;
          const distance = distanceToCandidate(candidate);
          return distance === undefined || distance <= myProfile.maxDistanceKm;
        })
      : candidates;

    // Se antepone al resultado en vez de dejarlo al orden por afinidad de
    // intereses — así aparece pronto para un usuario nuevo, no en algún punto
    // arbitrario de las hasta 100 candidatas del pool.
    const featured = withinDistance.filter(isFeatured);
    const rest = withinDistance.filter((candidate) => !isFeatured(candidate));
    const sortedByAffinity = [
      ...featured,
      ...rest.sort((a, b) => matcher.sharedInterests(b.profile).length - matcher.sharedInterests(a.profile).length),
    ];

    const batch = await Promise.all(
      sortedByAffinity.slice(0, BATCH_SIZE).map(async (candidate) => ({
        id: candidate.id,
        name: candidate.profile?.name,
        age: candidate.profile ? ageFromBirthdate(candidate.profile.birthdate) : undefined,
        bio: candidate.profile?.bio,
        photos: await resolvePhotos(candidate.photos),
        distanceKm: distanceToCandidate(candidate),
        sharedInterests: matcher.sharedInterests(candidate.profile),
        country: candidate.profile?.country,
        city: candidate.profile?.city,
        sharedIntentions: matcher.sharedIntentions(candidate.profile),
        sharedLanguages: matcher.sharedLanguages(candidate.profile),
      }))
    );

    res.json(batch);
  })
);

const EXPLORE_PAGE_SIZE = 12;

const exploreQuerySchema = z.object({
  intention: z.enum(["RELATIONSHIP", "CASUAL", "INTERCULTURAL", "NEW_EXPERIENCES"]),
  page: z.coerce.number().int().positive().default(1),
});

// A diferencia de /next (la cola de swipe), Explorar es una superficie de
// navegación aparte: no excluye ya-swipeados (reaparecer acá está bien), sí
// excluye ya-matcheados (verlos como "por descubrir" sería confuso). Los
// filtros de preferencia de citas (género/edad) solo aplican para la
// categoría RELATIONSHIP — para Amistad/Planes/Negocios no tiene sentido
// limitar por preferencia romántica.
router.get(
  "/explore",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const { intention, page } = exploreQuerySchema.parse(req.query);

    const myProfile = await prisma.profile.findUnique({
      where: { userId },
      include: { interests: true },
    });
    if (!myProfile) throw new HttpError(400, "Complete your profile before browsing");

    const [blocks, matches] = await Promise.all([
      prisma.block.findMany({
        where: { OR: [{ userId }, { blockedUserId: userId }] },
        select: { userId: true, blockedUserId: true },
      }),
      prisma.match.findMany({
        where: { OR: [{ userAId: userId }, { userBId: userId }], status: "ACTIVE", unmatchedAt: null },
        select: { userAId: true, userBId: true },
      }),
    ]);

    const excludedIds = new Set<string>([
      userId,
      ...blocks.map((b) => (b.userId === userId ? b.blockedUserId : b.userId)),
      ...matches.map((m) => (m.userAId === userId ? m.userBId : m.userAId)),
    ]);

    const where: Prisma.UserWhereInput = {
      id: { notIn: Array.from(excludedIds) },
      AND: [
        { OR: [{ isNpc: false }, { npcProfile: { active: true } }] },
        ...(myProfile.requireVerifiedMatches ? [{ emailVerified: true }] : []),
        {
          // Mismo motivo que en /next: el bot FEATURED_MATCH le debe llegar a
          // todo el mundo sin importar categoría/intención ni preferencia.
          OR: [
            {
              profile: {
                is: {
                  intentions: { has: intention },
                  ...(intention === "RELATIONSHIP"
                    ? {
                        gender: myProfile.preferredGenders.length
                          ? { in: myProfile.preferredGenders as ("MALE" | "FEMALE" | "OTHER")[] }
                          : undefined,
                        birthdate: {
                          gte: yearsAgo(myProfile.maxAge),
                          lte: yearsAgo(myProfile.minAge),
                        },
                      }
                    : {}),
                },
              },
            },
            { npcProfile: { matchBehavior: "FEATURED_MATCH" } },
          ],
        },
      ],
    };

    const [total, candidates] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        include: { profile: { include: { interests: true } }, photos: { orderBy: { order: "asc" } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * EXPLORE_PAGE_SIZE,
        take: EXPLORE_PAGE_SIZE,
      }),
    ]);

    const matcher = createMatcher(myProfile);
    const items = await Promise.all(
      candidates.map(async (candidate) => ({
        id: candidate.id,
        name: candidate.profile?.name,
        age: candidate.profile ? ageFromBirthdate(candidate.profile.birthdate) : undefined,
        bio: candidate.profile?.bio,
        photos: await resolvePhotos(candidate.photos),
        sharedInterests: matcher.sharedInterests(candidate.profile),
        country: candidate.profile?.country,
        city: candidate.profile?.city,
        sharedIntentions: matcher.sharedIntentions(candidate.profile),
        sharedLanguages: matcher.sharedLanguages(candidate.profile),
      }))
    );

    res.json({ items, total, page, pageSize: EXPLORE_PAGE_SIZE, hasMore: page * EXPLORE_PAGE_SIZE < total });
  })
);

router.get(
  "/:userId",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const targetUserId = req.params.userId;

    if (targetUserId === userId) throw new HttpError(400, "Cannot view your own profile this way");

    const block = await prisma.block.findFirst({
      where: {
        OR: [
          { userId, blockedUserId: targetUserId },
          { userId: targetUserId, blockedUserId: userId },
        ],
      },
    });
    if (block) throw new HttpError(404, "Profile not found");

    const myProfile = await prisma.profile.findUnique({
      where: { userId },
      include: { interests: true },
    });
    if (!myProfile) throw new HttpError(400, "Complete your profile before browsing");

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        profile: { include: { interests: true } },
        photos: { orderBy: { order: "asc" } },
      },
    });
    if (!target || !target.profile) throw new HttpError(404, "Profile not found");

    const matcher = createMatcher(myProfile);
    const affinityScore =
      matcher.sharedInterests(target.profile).length +
      matcher.sharedIntentions(target.profile).length +
      matcher.sharedLanguages(target.profile).length;
    const affinity = affinityFromScore(affinityScore);

    res.json({
      id: target.id,
      name: target.profile.name,
      age: ageFromBirthdate(target.profile.birthdate),
      bio: target.profile.bio,
      photos: await resolvePhotos(target.photos),
      country: target.profile.country,
      city: target.profile.city,
      interests: [
        ...target.profile.interests.map((interest) => interest.label),
        ...target.profile.customTags,
      ],
      intentions: target.profile.intentions,
      languages: [target.profile.primaryLanguage, ...target.profile.otherLanguages].filter(
        (lang): lang is string => Boolean(lang)
      ),
      affinity,
    });
  })
);

export default router;
