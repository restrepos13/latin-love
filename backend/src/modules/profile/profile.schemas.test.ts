import { describe, expect, it } from "vitest";
import { extractInterestsSchema, isAtLeastMinAge, upsertProfileSchema } from "./profile.schemas";

const ADULT_BIRTHDATE = "1995-06-15";

const NOW = new Date("2026-08-26T12:00:00Z");

describe("isAtLeastMinAge", () => {
  it("accepts someone whose 18th birthday is exactly today", () => {
    expect(isAtLeastMinAge(new Date("2008-08-26"), NOW)).toBe(true);
  });

  it("rejects someone who turns 18 tomorrow", () => {
    expect(isAtLeastMinAge(new Date("2008-08-27"), NOW)).toBe(false);
  });

  it("accepts someone clearly over 18", () => {
    expect(isAtLeastMinAge(new Date("1990-01-01"), NOW)).toBe(true);
  });
});

describe("upsertProfileSchema birthdate validation", () => {
  const basePayload = {
    name: "Test",
    gender: "OTHER" as const,
  };

  it("rejects a birthdate that makes the user under 18", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, birthdate: "2015-01-01" });
    expect(result.success).toBe(false);
  });

  it("accepts a birthdate for an adult", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, birthdate: ADULT_BIRTHDATE });
    expect(result.success).toBe(true);
  });
});

describe("upsertProfileSchema country validation", () => {
  const basePayload = {
    name: "Test",
    gender: "OTHER" as const,
    birthdate: ADULT_BIRTHDATE,
  };

  it("accepts a real country name", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, country: "Colombia" });
    expect(result.success).toBe(true);
  });

  it("rejects a made-up country name", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, country: "Wakanda" });
    expect(result.success).toBe(false);
  });

  it("allows omitting country entirely", () => {
    const result = upsertProfileSchema.safeParse(basePayload);
    expect(result.success).toBe(true);
  });
});

describe("upsertProfileSchema intentions validation", () => {
  const basePayload = {
    name: "Test",
    gender: "OTHER" as const,
    birthdate: ADULT_BIRTHDATE,
  };

  it("accepts a list of valid intentions", () => {
    const result = upsertProfileSchema.safeParse({
      ...basePayload,
      intentions: ["RELATIONSHIP", "NEW_EXPERIENCES"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid intention value", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, intentions: ["MARRIAGE"] });
    expect(result.success).toBe(false);
  });

  it("defaults to an empty array when omitted", () => {
    const result = upsertProfileSchema.safeParse(basePayload);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.intentions).toEqual([]);
  });
});

describe("upsertProfileSchema language validation", () => {
  const basePayload = {
    name: "Test",
    gender: "OTHER" as const,
    birthdate: ADULT_BIRTHDATE,
  };

  it("accepts a real language code for primaryLanguage", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, primaryLanguage: "es" });
    expect(result.success).toBe(true);
  });

  it("rejects an unsupported primaryLanguage code", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, primaryLanguage: "de" });
    expect(result.success).toBe(false);
  });

  it("accepts a list of real otherLanguages codes", () => {
    const result = upsertProfileSchema.safeParse({
      ...basePayload,
      otherLanguages: ["en", "pt"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an unsupported otherLanguages code", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, otherLanguages: ["de"] });
    expect(result.success).toBe(false);
  });

  it("allows omitting both language fields, defaulting otherLanguages to []", () => {
    const result = upsertProfileSchema.safeParse(basePayload);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.otherLanguages).toEqual([]);
  });
});

describe("upsertProfileSchema numeric range validation", () => {
  const basePayload = {
    name: "Test",
    gender: "OTHER" as const,
    birthdate: ADULT_BIRTHDATE,
  };

  it("rejects a minAge above 99 (was unbounded, overflowed the INT4 column in prod)", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, minAge: 90_000_000_000 });
    expect(result.success).toBe(false);
  });

  it("rejects a maxAge below 18 (was unbounded on the low end)", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, maxAge: 5 });
    expect(result.success).toBe(false);
  });

  it("rejects a maxDistanceKm above 20000 (was unbounded, overflowed the INT4 column in prod)", () => {
    const result = upsertProfileSchema.safeParse({ ...basePayload, maxDistanceKm: 90_000_000_000 });
    expect(result.success).toBe(false);
  });

  it("accepts realistic values at the edges of each range", () => {
    const result = upsertProfileSchema.safeParse({
      ...basePayload,
      minAge: 18,
      maxAge: 99,
      maxDistanceKm: 20_000,
    });
    expect(result.success).toBe(true);
  });
});

describe("extractInterestsSchema", () => {
  it("accepts a non-empty bio", () => {
    const result = extractInterestsSchema.safeParse({ bio: "Me encanta viajar y la fotografía." });
    expect(result.success).toBe(true);
  });

  it("rejects an empty bio", () => {
    const result = extractInterestsSchema.safeParse({ bio: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a bio over 2000 characters", () => {
    const result = extractInterestsSchema.safeParse({ bio: "a".repeat(2001) });
    expect(result.success).toBe(false);
  });
});
