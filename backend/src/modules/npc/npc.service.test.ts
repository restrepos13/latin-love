import { describe, expect, it } from "vitest";
import { applyChronotypeAdjustment, resolveBaseReplyDelayRange } from "./npc.service";

const BASE_MIN = 2000;
const BASE_MAX = 6000;

describe("resolveBaseReplyDelayRange", () => {
  const npcProfile = { replyDelayMinMs: BASE_MIN, replyDelayMaxMs: BASE_MAX };

  it("uses the character's normal range when no override is set", () => {
    const relationship = { replyDelayMinMsOverride: null, replyDelayMaxMsOverride: null };
    expect(resolveBaseReplyDelayRange(npcProfile, relationship)).toEqual([BASE_MIN, BASE_MAX]);
  });

  it("uses the per-relationship override when both fields are set", () => {
    const relationship = { replyDelayMinMsOverride: 30_000, replyDelayMaxMsOverride: 300_000 };
    expect(resolveBaseReplyDelayRange(npcProfile, relationship)).toEqual([30_000, 300_000]);
  });

  it("falls back to the character's range if only one override field is set", () => {
    const onlyMin = { replyDelayMinMsOverride: 30_000, replyDelayMaxMsOverride: null };
    const onlyMax = { replyDelayMinMsOverride: null, replyDelayMaxMsOverride: 300_000 };
    expect(resolveBaseReplyDelayRange(npcProfile, onlyMin)).toEqual([BASE_MIN, BASE_MAX]);
    expect(resolveBaseReplyDelayRange(npcProfile, onlyMax)).toEqual([BASE_MIN, BASE_MAX]);
  });
});

describe("applyChronotypeAdjustment", () => {
  it("leaves the range unchanged for flexible at any hour", () => {
    expect(applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "flexible", 3)).toEqual([BASE_MIN, BASE_MAX]);
    expect(applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "flexible", 14)).toEqual([BASE_MIN, BASE_MAX]);
  });

  it("speeds up a night_owl during its late-night window", () => {
    const [min, max] = applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "night_owl", 2);
    expect(min).toBeLessThan(BASE_MIN);
    expect(max).toBeLessThan(BASE_MAX);
  });

  it("slows down a night_owl during the day", () => {
    const [min, max] = applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "night_owl", 14);
    expect(min).toBeGreaterThan(BASE_MIN);
    expect(max).toBeGreaterThan(BASE_MAX);
  });

  it("speeds up an early_bird in the early morning", () => {
    const [min, max] = applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "early_bird", 6);
    expect(min).toBeLessThan(BASE_MIN);
    expect(max).toBeLessThan(BASE_MAX);
  });

  it("slows down an early_bird late at night", () => {
    const [min, max] = applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "early_bird", 23);
    expect(min).toBeGreaterThan(BASE_MIN);
    expect(max).toBeGreaterThan(BASE_MAX);
  });

  it("never produces a delay below the floor even with a tiny base range", () => {
    const [min, max] = applyChronotypeAdjustment(100, 200, "night_owl", 14);
    expect(min).toBeGreaterThanOrEqual(500);
    expect(max).toBeGreaterThanOrEqual(1000);
  });

  it("handles a window that wraps past midnight correctly at the boundary hours", () => {
    // night_owl's active window is 10pm–4am — 22 and 3 are inside, 4 and 21 are outside.
    const insideLate = applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "night_owl", 22);
    const insideEarly = applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "night_owl", 3);
    const outsideAfter = applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "night_owl", 4);
    const outsideBefore = applyChronotypeAdjustment(BASE_MIN, BASE_MAX, "night_owl", 21);

    expect(insideLate[0]).toBeLessThan(BASE_MIN);
    expect(insideEarly[0]).toBeLessThan(BASE_MIN);
    expect(outsideAfter[0]).toBeGreaterThan(BASE_MIN);
    expect(outsideBefore[0]).toBeGreaterThan(BASE_MIN);
  });
});
