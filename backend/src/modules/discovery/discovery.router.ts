import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { distanceKm } from "../../lib/geo";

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

    const myInterestIds = new Set(myProfile.interests.map((interest) => interest.id));
    const myCustomTags = new Set(myProfile.customTags.map((tag) => tag.toLowerCase()));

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
      include: {
        profile: { include: { interests: true } },
        photos: { orderBy: { order: "asc" } },
      },
      take: CANDIDATE_POOL_SIZE,
    });

    function sharedInterests(candidate: (typeof candidates)[number]): string[] {
      if (!candidate.profile) return [];
      const fromCatalog = candidate.profile.interests
        .filter((interest) => myInterestIds.has(interest.id))
        .map((interest) => interest.label);
      const fromCustomTags = candidate.profile.customTags.filter((tag) =>
        myCustomTags.has(tag.toLowerCase())
      );
      return [...fromCatalog, ...fromCustomTags];
    }

    const myIntentions = new Set(myProfile.intentions);
    const myLanguages = new Set(
      [myProfile.primaryLanguage, ...myProfile.otherLanguages].filter(
        (lang): lang is string => Boolean(lang)
      )
    );

    function sharedIntentions(candidate: (typeof candidates)[number]) {
      return (candidate.profile?.intentions ?? []).filter((intention) => myIntentions.has(intention));
    }

    function sharedLanguages(candidate: (typeof candidates)[number]): string[] {
      const theirs = [candidate.profile?.primaryLanguage, ...(candidate.profile?.otherLanguages ?? [])].filter(
        (lang): lang is string => Boolean(lang)
      );
      return theirs.filter((lang) => myLanguages.has(lang));
    }

    const myLat = myProfile.lat;
    const myLng = myProfile.lng;
    const hasOwnLocation = myLat != null && myLng != null;

    function distanceToCandidate(candidate: (typeof candidates)[number]): number | undefined {
      if (myLat == null || myLng == null || candidate.profile?.lat == null || candidate.profile?.lng == null) {
        return undefined;
      }
      return distanceKm(myLat, myLng, candidate.profile.lat, candidate.profile.lng);
    }

    const withinDistance = hasOwnLocation
      ? candidates.filter((candidate) => {
          const distance = distanceToCandidate(candidate);
          return distance === undefined || distance <= myProfile.maxDistanceKm;
        })
      : candidates;

    const sortedByAffinity = [...withinDistance].sort(
      (a, b) => sharedInterests(b).length - sharedInterests(a).length
    );

    const batch = sortedByAffinity.slice(0, BATCH_SIZE).map((candidate) => ({
      id: candidate.id,
      name: candidate.profile?.name,
      age: candidate.profile ? ageFromBirthdate(candidate.profile.birthdate) : undefined,
      bio: candidate.profile?.bio,
      photos: candidate.photos,
      distanceKm: distanceToCandidate(candidate),
      sharedInterests: sharedInterests(candidate),
      country: candidate.profile?.country,
      city: candidate.profile?.city,
      sharedIntentions: sharedIntentions(candidate),
      sharedLanguages: sharedLanguages(candidate),
    }));

    res.json(batch);
  })
);

export default router;
