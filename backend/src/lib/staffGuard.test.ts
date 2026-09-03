import { describe, expect, it } from "vitest";
import { wouldRemoveLastDev } from "./staffGuard";

describe("wouldRemoveLastDev", () => {
  it("blocks removing DEV access from the only remaining DEV", () => {
    expect(wouldRemoveLastDev({ currentDevCount: 1, targetIsDev: true, targetStaysDevAfter: false })).toBe(true);
  });

  it("allows removing a DEV when at least one other DEV remains", () => {
    expect(wouldRemoveLastDev({ currentDevCount: 2, targetIsDev: true, targetStaysDevAfter: false })).toBe(false);
  });

  it("allows any change to someone who isn't currently DEV", () => {
    expect(wouldRemoveLastDev({ currentDevCount: 1, targetIsDev: false, targetStaysDevAfter: false })).toBe(false);
  });

  it("allows a change that keeps the target as DEV (e.g. editing something else)", () => {
    expect(wouldRemoveLastDev({ currentDevCount: 1, targetIsDev: true, targetStaysDevAfter: true })).toBe(false);
  });

  it("also blocks if the count is already 0 or negative somehow — fails safe, not open", () => {
    expect(wouldRemoveLastDev({ currentDevCount: 0, targetIsDev: true, targetStaysDevAfter: false })).toBe(true);
  });
});
