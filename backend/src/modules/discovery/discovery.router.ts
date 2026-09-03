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
import { computeAffinityPercentage } from "../profile/profile.router";
import {
  buildRomanticEligibilityWhere,
  buildSwipeAndBlockExclusions,
  effectiveCoords,
  partitionFeaturedAndFilterDistance,
} from "./eligibility";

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

    const excludedIds = await buildSwipeAndBlockExclusions(userId);

    const candidates = await prisma.user.findMany({
      where: {
        id: { notIn: Array.from(excludedIds) },
        // Un NPC marcado inactivo desde el panel de dev no debe aparecer en el
        // descubrimiento de nadie más, aunque su perfil siga existiendo — ver
        // eligibility.ts para el resto de la regla (edad/género/bypass del
        // bot destacado).
        ...buildRomanticEligibilityWhere(myProfile, { verifiedOnly: myProfile.requireVerifiedMatches }),
      },
      include: {
        profile: { include: { interests: true } },
        photos: { orderBy: { order: "asc" } },
        npcProfile: { select: { matchBehavior: true } },
      },
      take: CANDIDATE_POOL_SIZE,
    });

    // Modo viaje: si está activo, las distancias se miden desde la ciudad
    // elegida, igual que el filtro de partitionFeaturedAndFilterDistance.
    const { lat: myLat, lng: myLng } = effectiveCoords(myProfile);

    function distanceToCandidate(candidate: (typeof candidates)[number]): number | undefined {
      if (myLat == null || myLng == null || candidate.profile?.lat == null || candidate.profile?.lng == null) {
        return undefined;
      }
      return distanceKm(myLat, myLng, candidate.profile.lat, candidate.profile.lng);
    }

    // Filtro de distancia (saltado para el destacado) + partición isFeatured
    // — ver eligibility.ts, reusado tal cual por GET /discovery/cupido-recommendations.
    const { featured, rest } = partitionFeaturedAndFilterDistance(candidates, myProfile);

    // Se antepone al resultado en vez de dejarlo al orden por afinidad de
    // intereses — así aparece pronto para un usuario nuevo, no en algún punto
    // arbitrario de las hasta 100 candidatas del pool.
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

const RECOMMENDATION_SLOTS = 3;

// El bot NPC (destacado o decorativo) no tiene un Profile propio impulsado
// por el quiz de Afinidad de Cupido en el mismo sentido que un usuario real
// (nadie llenó el quiz "como" el bot) — se le asigna un porcentaje fijo alto
// en vez de intentar calcular una señal que no existe. 92 (no 100): mismo
// espíritu que el tope de computeAffinityPercentage, nunca prometer 100%.
const NPC_AFFINITY_PERCENTAGE = 92;

function totalAffinityScore(matcher: ReturnType<typeof createMatcher>, profile: ProfileLike): number {
  return (
    matcher.sharedInterests(profile).length +
    matcher.sharedIntentions(profile).length +
    matcher.sharedLanguages(profile).length
  );
}

// GET /discovery/cupido-recommendations — carrusel de 3 tarjetas del quiz
// "Afinidad de Cupido". Reusa la misma elegibilidad de /next (eligibility.ts)
// para no duplicar la regla del bot destacado en un segundo lugar. Escalera
// de respaldo explícita (ver plan): destacado -> reales por afinidad ->
// decorativos elegibles -> decorativos con elegibilidad relajada. Si aun así
// no se llega a 3 (mercado nuevo sin suficientes NPCs sembrados), se
// devuelven los que se encontraron más un total real — nunca se asume que
// siempre hay 3, y nunca se lanza/500 por un pool corto.
router.get(
  "/cupido-recommendations",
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
    const excludedIds = await buildSwipeAndBlockExclusions(userId);
    const eligibilityWhere = buildRomanticEligibilityWhere(myProfile, {
      verifiedOnly: myProfile.requireVerifiedMatches,
    });

    const pool = await prisma.user.findMany({
      where: {
        id: { notIn: Array.from(excludedIds) },
        ...eligibilityWhere,
      },
      include: {
        profile: { include: { interests: true } },
        photos: { orderBy: { order: "asc" } },
        npcProfile: { select: { matchBehavior: true } },
      },
      take: CANDIDATE_POOL_SIZE,
    });

    const { featured, rest } = partitionFeaturedAndFilterDistance(pool, myProfile);

    // 2. Usuarios reales elegibles, ordenados por afinidad (createMatcher).
    const realUsers = rest
      .filter((candidate) => !candidate.isNpc)
      .sort((a, b) => totalAffinityScore(matcher, b.profile) - totalAffinityScore(matcher, a.profile));

    // 3. Bots decorativos elegibles (misma WHERE que el resto del pool) —
    // todo NPC que llegue a `rest` es DECORATIVE_REJECT por definición (el
    // único otro valor del enum, FEATURED_MATCH, ya quedó en `featured`).
    const decorativeFromPool = rest.filter((candidate) => candidate.isNpc);

    type Candidate = (typeof pool)[number];
    const selected: Candidate[] = [];
    const selectedIds = new Set<string>();

    function take(list: Candidate[]): void {
      for (const candidate of list) {
        if (selected.length >= RECOMMENDATION_SLOTS) break;
        if (selectedIds.has(candidate.id)) continue;
        selected.push(candidate);
        selectedIds.add(candidate.id);
      }
    }

    // 1. Bot destacado, si es elegible → slot 1 (a lo sumo un bot destacado
    // real en todo el roster, pero por si acaso solo se toma uno).
    take(featured.slice(0, 1));
    take(realUsers);
    take(decorativeFromPool);

    // 4. Si todavía faltan, relajar la WHERE de elegibilidad SOLO para bots
    // decorativos (sin filtro de edad/género/distancia) — extensión directa
    // del mismo principio que ya existe para el destacado: un bot decorativo
    // nunca chatea de verdad, así que no hay riesgo en mostrarlo fuera de la
    // preferencia romántica declarada.
    if (selected.length < RECOMMENDATION_SLOTS) {
      const relaxedDecorative = await prisma.user.findMany({
        where: {
          id: { notIn: Array.from(new Set([...excludedIds, ...selectedIds])) },
          isNpc: true,
          npcProfile: { matchBehavior: "DECORATIVE_REJECT", active: true },
        },
        include: {
          profile: { include: { interests: true } },
          photos: { orderBy: { order: "asc" } },
          npcProfile: { select: { matchBehavior: true } },
        },
        take: RECOMMENDATION_SLOTS - selected.length,
      });
      take(relaxedDecorative);
    }

    // 5. Se devuelve lo que se haya encontrado (puede ser menos de 3) más un
    // total real — el frontend debe poder renderizar 1-2 tarjetas o un
    // estado vacío sin romperse.
    const items = await Promise.all(
      selected.map(async (candidate) => {
        const isFeatured = candidate.npcProfile?.matchBehavior === "FEATURED_MATCH";
        return {
          id: candidate.id,
          name: candidate.profile?.name ?? "",
          age: candidate.profile ? ageFromBirthdate(candidate.profile.birthdate) : 0,
          bio: candidate.profile?.bio ?? null,
          photos: await resolvePhotos(candidate.photos),
          country: candidate.profile?.country ?? null,
          city: candidate.profile?.city ?? null,
          sharedInterests: matcher.sharedInterests(candidate.profile),
          isFeatured,
          affinityPercent: candidate.isNpc
            ? NPC_AFFINITY_PERCENTAGE
            : computeAffinityPercentage(myProfile, {
                candidateQuiz: candidate.profile ?? {
                  seekingType: null,
                  idealWeekend: null,
                  partnerValue: null,
                  wantsKids: null,
                },
                sharedSignalsCount: totalAffinityScore(matcher, candidate.profile),
              }),
        };
      })
    );

    res.json({ items, total: items.length });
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
        // Mismo filtro de "ocultarme" que /next (ver eligibility.ts). Se repite
        // acá en vez de reusar buildRomanticEligibilityWhere porque /explore
        // diverge a propósito en el resto de sus reglas — pero esconderse es
        // una promesa de privacidad, no una regla de afinidad: tiene que valer
        // en las dos pantallas o no vale en ninguna.
        { NOT: { profile: { is: { discoverable: false } } } },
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
                          ? { in: myProfile.preferredGenders as ("MALE" | "FEMALE" | "TRANS" | "OTHER")[] }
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
