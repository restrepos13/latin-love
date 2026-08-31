import { describe, expect, it } from "vitest";
import type { Profile } from "@prisma/client";
import { buildRomanticEligibilityWhere, effectiveCoords, partitionFeaturedAndFilterDistance } from "./eligibility";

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
    expect(clauses).toHaveLength(3);
    expect(clauses.some((clause) => "emailVerified" in clause)).toBe(false);
  });

  it("adds an emailVerified:true clause when verifiedOnly is true", () => {
    const where = buildRomanticEligibilityWhere(makeProfile(), { verifiedOnly: true });
    const clauses = andClauses(where);
    expect(clauses).toHaveLength(4);
    expect(clauses).toContainEqual({ emailVerified: true });
  });

  // "Privacidad y viajes": el filtro va siempre, sin depender de ninguna
  // opción — ocultarse es una promesa que no debe poder quedar apagada.
  it("always excludes profiles that opted out of being discoverable", () => {
    for (const verifiedOnly of [false, true]) {
      const clauses = andClauses(buildRomanticEligibilityWhere(makeProfile(), { verifiedOnly }));
      expect(clauses).toContainEqual({ NOT: { profile: { is: { discoverable: false } } } });
    }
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

describe("effectiveCoords", () => {
  it("uses the real location when travel mode is off", () => {
    expect(effectiveCoords(makeProfile({ lat: 4.6, lng: -74.1 }))).toEqual({ lat: 4.6, lng: -74.1 });
  });

  it("uses the travel location when both travel coordinates are set", () => {
    const profile = makeProfile({ lat: 4.6, lng: -74.1, travelLat: 19.4, travelLng: -99.1 });
    expect(effectiveCoords(profile)).toEqual({ lat: 19.4, lng: -99.1 });
  });

  // Media coordenada no ubica nada: si solo una quedó guardada (un borrado a
  // medias, por ejemplo), se cae a la ubicación real en vez de mezclar una
  // latitud de viaje con una longitud de casa, que apuntaría a un punto donde
  // el usuario nunca estuvo.
  it("falls back to the real location when only one travel coordinate is set", () => {
    const onlyLat = makeProfile({ lat: 4.6, lng: -74.1, travelLat: 19.4, travelLng: null });
    const onlyLng = makeProfile({ lat: 4.6, lng: -74.1, travelLat: null, travelLng: -99.1 });
    expect(effectiveCoords(onlyLat)).toEqual({ lat: 4.6, lng: -74.1 });
    expect(effectiveCoords(onlyLng)).toEqual({ lat: 4.6, lng: -74.1 });
  });
});

describe("partitionFeaturedAndFilterDistance", () => {
  it("measures distance from the travel location when travel mode is on", () => {
    // Sin modo viaje este candidato queda fuera del radio de 50 km; con el
    // viaje puesto en su misma ciudad, entra.
    const myProfile = makeProfile({
      lat: 4.6,
      lng: -74.1,
      maxDistanceKm: 50,
      travelLat: 19.4,
      travelLng: -99.1,
    });
    const inMexicoCity = candidate({ id: "cdmx", profile: { lat: 19.41, lng: -99.11 } });

    const { rest } = partitionFeaturedAndFilterDistance([inMexicoCity], myProfile);

    expect(rest.map((c) => c.id)).toEqual(["cdmx"]);
  });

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
