import { describe, expect, it } from "vitest";
import type { Profile } from "@prisma/client";
import { buildRomanticEligibilityWhere, partitionFeaturedAndFilterDistance } from "./eligibility";

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    userId: "me",
    name: "Test",
    birthdate: new Date("1995-01-01"),
    gender: "FEMALE",
    bio: null,
    country: null,
    city: null,
    lat: null,
    lng: null,
    preferredGenders: ["MALE"],
    minAge: 25,
    maxAge: 35,
    maxDistanceKm: 50,
    customTags: [],
    intentions: [],
    primaryLanguage: null,
    otherLanguages: [],
    requireVerifiedMatches: false,
    lastRecommendationCheckAt: null,
    seekingType: null,
    idealWeekend: null,
    partnerValue: null,
    wantsKids: null,
    ...overrides,
  } as Profile;
}

// Prisma.UserWhereInput's AND is typed loosely (an array-or-single value) —
// las pruebas lo tratan como array simple, que es lo único que produce esta
// función.
function andClauses(where: ReturnType<typeof buildRomanticEligibilityWhere>): any[] {
  return where.AND as any[];
}

describe("buildRomanticEligibilityWhere", () => {
  it("does not add an emailVerified clause when verifiedOnly is false", () => {
    const where = buildRomanticEligibilityWhere(makeProfile(), { verifiedOnly: false });
    const clauses = andClauses(where);
    expect(clauses).toHaveLength(2);
    expect(clauses.some((clause) => "emailVerified" in clause)).toBe(false);
  });

  it("adds an emailVerified:true clause when verifiedOnly is true", () => {
    const where = buildRomanticEligibilityWhere(makeProfile(), { verifiedOnly: true });
    const clauses = andClauses(where);
    expect(clauses).toHaveLength(3);
    expect(clauses).toContainEqual({ emailVerified: true });
  });

  it("always keeps the isNpc/active NPC-visibility clause first", () => {
    const where = buildRomanticEligibilityWhere(makeProfile(), { verifiedOnly: false });
    const clauses = andClauses(where);
    expect(clauses[0]).toEqual({ OR: [{ isNpc: false }, { npcProfile: { active: true } }] });
  });

  it("restricts gender to preferredGenders, but bypasses that for the featured bot", () => {
    const where = buildRomanticEligibilityWhere(makeProfile({ preferredGenders: ["MALE", "OTHER"] }), {
      verifiedOnly: false,
    });
    const clauses = andClauses(where);
    const genderClause = clauses[clauses.length - 1];
    expect(genderClause.OR[0].profile.is.gender).toEqual({ in: ["MALE", "OTHER"] });
    expect(genderClause.OR[1]).toEqual({ npcProfile: { matchBehavior: "FEATURED_MATCH" } });
  });

  it("leaves gender unrestricted when preferredGenders is empty", () => {
    const where = buildRomanticEligibilityWhere(makeProfile({ preferredGenders: [] }), { verifiedOnly: false });
    const clauses = andClauses(where);
    const genderClause = clauses[clauses.length - 1];
    expect(genderClause.OR[0].profile.is.gender).toBeUndefined();
  });

  it("constrains birthdate to the configured age range (min/max swapped into lte/gte)", () => {
    const where = buildRomanticEligibilityWhere(makeProfile({ minAge: 20, maxAge: 30 }), { verifiedOnly: false });
    const clauses = andClauses(where);
    const genderClause = clauses[clauses.length - 1];
    const { gte, lte } = genderClause.OR[0].profile.is.birthdate;
    expect(gte).toBeInstanceOf(Date);
    expect(lte).toBeInstanceOf(Date);
    // gte = hace maxAge años (más atrás en el tiempo) < lte = hace minAge años (más reciente).
    expect(gte.getTime()).toBeLessThan(lte.getTime());
  });
});

interface TestCandidate {
  id: string;
  npcProfile?: { matchBehavior: string } | null;
  profile?: { lat: number | null; lng: number | null } | null;
}

function candidate(overrides: Partial<TestCandidate> & { id: string }): TestCandidate {
  return {
    npcProfile: null,
    profile: { lat: 4.6, lng: -74.1 },
    ...overrides,
  };
}

describe("partitionFeaturedAndFilterDistance", () => {
  it("always keeps the featured bot, even far away", () => {
    const myProfile = makeProfile({ lat: 4.6, lng: -74.1, maxDistanceKm: 50 });
    const bot = candidate({
      id: "bot",
      npcProfile: { matchBehavior: "FEATURED_MATCH" },
      profile: { lat: 40, lng: -70 },
    });

    const { featured, rest } = partitionFeaturedAndFilterDistance([bot], myProfile);

    expect(featured.map((c) => c.id)).toEqual(["bot"]);
    expect(rest).toEqual([]);
  });

  it("filters out a non-featured candidate beyond maxDistanceKm", () => {
    const myProfile = makeProfile({ lat: 4.6, lng: -74.1, maxDistanceKm: 50 });
    const near = candidate({ id: "near", profile: { lat: 4.61, lng: -74.11 } });
    const far = candidate({ id: "far", profile: { lat: 40, lng: -70 } });

    const { featured, rest } = partitionFeaturedAndFilterDistance([near, far], myProfile);

    expect(featured).toEqual([]);
    expect(rest.map((c) => c.id)).toEqual(["near"]);
  });

  it("keeps a candidate with unknown location instead of filtering it out", () => {
    const myProfile = makeProfile({ lat: 4.6, lng: -74.1, maxDistanceKm: 50 });
    const noLocation = candidate({ id: "no-loc", profile: { lat: null, lng: null } });

    const { rest } = partitionFeaturedAndFilterDistance([noLocation], myProfile);

    expect(rest.map((c) => c.id)).toEqual(["no-loc"]);
  });

  it("skips distance filtering entirely when I have no location set", () => {
    const myProfile = makeProfile({ lat: null, lng: null, maxDistanceKm: 1 });
    const far = candidate({ id: "far", profile: { lat: 40, lng: -70 } });

    const { rest } = partitionFeaturedAndFilterDistance([far], myProfile);

    expect(rest.map((c) => c.id)).toEqual(["far"]);
  });

  it("splits featured and non-featured candidates that are both within range", () => {
    const myProfile = makeProfile({ lat: 4.6, lng: -74.1, maxDistanceKm: 50 });
    const bot = candidate({ id: "bot", npcProfile: { matchBehavior: "FEATURED_MATCH" } });
    const real = candidate({ id: "real" });

    const { featured, rest } = partitionFeaturedAndFilterDistance([bot, real], myProfile);

    expect(featured.map((c) => c.id)).toEqual(["bot"]);
    expect(rest.map((c) => c.id)).toEqual(["real"]);
  });
});
