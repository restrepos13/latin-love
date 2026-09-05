import { describe, expect, it } from "vitest";
import { pushPastAcceptBlackoutWindow } from "./swipes.router";
import { getHourInCountry } from "../../lib/timezones";

describe("pushPastAcceptBlackoutWindow", () => {
  it("leaves a dueAt that already falls outside the blackout window untouched", () => {
    // 2026-01-15T18:00:00Z -> 12pm en Costa Rica (UTC-6), fuera de 1am-7am.
    const dueAt = new Date("2026-01-15T18:00:00.000Z");
    const result = pushPastAcceptBlackoutWindow(dueAt, "Costa Rica");
    expect(result.getTime()).toBe(dueAt.getTime());
  });

  it("nudges a dueAt that falls at 3am in the character's country forward until it's out of the blackout window", () => {
    // 2026-01-15T09:00:00Z -> 3am en Costa Rica (UTC-6).
    const dueAt = new Date("2026-01-15T09:00:00.000Z");
    const result = pushPastAcceptBlackoutWindow(dueAt, "Costa Rica");

    expect(result.getTime()).toBeGreaterThan(dueAt.getTime());
    expect(getHourInCountry("Costa Rica", result)).toBe(7);
  });

  it("nudges a dueAt sitting right at the edge of the window (6am) to just past it", () => {
    // 2026-01-15T12:00:00Z -> 6am en Costa Rica (UTC-6), última hora dentro de la franja [1,7).
    const dueAt = new Date("2026-01-15T12:00:00.000Z");
    const result = pushPastAcceptBlackoutWindow(dueAt, "Costa Rica");

    expect(getHourInCountry("Costa Rica", result)).toBe(7);
  });

  it("uses the default LatAm timezone when no country is given, and still nudges out of the blackout window", () => {
    // 2026-01-15T08:00:00Z -> 3am en Bogotá (UTC-5, el timezone por defecto).
    const dueAt = new Date("2026-01-15T08:00:00.000Z");
    const result = pushPastAcceptBlackoutWindow(dueAt, null);

    expect(getHourInCountry(null, result)).toBeGreaterThanOrEqual(7);
  });

  describe("with swipedAt (techo de 3 horas)", () => {
    it("nudges forward same as before when there's enough room before the 3h cap", () => {
      const swipedAt = new Date("2026-01-15T10:30:00.000Z"); // 4:30am en Costa Rica
      const dueAt = new Date("2026-01-15T11:00:00.000Z"); // 5am en Costa Rica, dentro de la franja
      const result = pushPastAcceptBlackoutWindow(dueAt, "Costa Rica", swipedAt);

      expect(getHourInCountry("Costa Rica", result)).toBe(7);
      expect(result.getTime()).toBeLessThanOrEqual(swipedAt.getTime() + 3 * 60 * 60_000);
    });

    it("nudges backward instead when forward would break the 3h cap, never going before the swipe", () => {
      const swipedAt = new Date("2026-01-15T05:00:00.000Z"); // 11pm en Costa Rica (día anterior)
      const dueAt = new Date("2026-01-15T07:30:00.000Z"); // 1:30am en Costa Rica, dentro de la franja
      const result = pushPastAcceptBlackoutWindow(dueAt, "Costa Rica", swipedAt);

      expect(getHourInCountry("Costa Rica", result)).toBe(0); // 12:30am, ya fuera de la franja
      expect(result.getTime()).toBeGreaterThanOrEqual(swipedAt.getTime());
      expect(result.getTime()).toBeLessThanOrEqual(swipedAt.getTime() + 3 * 60 * 60_000);
    });

    it("in the rare case where neither direction can escape the window, still never exceeds the 3h cap", () => {
      const swipedAt = new Date("2026-01-15T09:00:00.000Z"); // 3am en Costa Rica, ya dentro de la franja
      const dueAt = new Date("2026-01-15T09:15:00.000Z"); // 3:15am, el mínimo del rango
      const result = pushPastAcceptBlackoutWindow(dueAt, "Costa Rica", swipedAt);

      expect(result.getTime()).toBeGreaterThanOrEqual(swipedAt.getTime());
      expect(result.getTime()).toBeLessThanOrEqual(swipedAt.getTime() + 3 * 60 * 60_000);
    });
  });
});
