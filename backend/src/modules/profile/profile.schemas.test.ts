import { describe, expect, it } from "vitest";
import { isAtLeastMinAge, upsertProfileSchema } from "./profile.schemas";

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
    const result = upsertProfileSchema.safeParse({ ...basePayload, birthdate: "1995-06-15" });
    expect(result.success).toBe(true);
  });
});
