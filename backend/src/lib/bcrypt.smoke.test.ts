import { describe, expect, it } from "vitest";
import bcrypt from "bcrypt";

// Smoke test for the bcrypt@6 upgrade (fixes a critical tar/node-pre-gyp
// vulnerability chain) — confirms hash/compare behavior is unchanged.
describe("bcrypt", () => {
  it("hashes and verifies a password round-trip", () => {
    const hash = bcrypt.hashSync("correct-password", 10);
    expect(bcrypt.compareSync("correct-password", hash)).toBe(true);
    expect(bcrypt.compareSync("wrong-password", hash)).toBe(false);
  });
});
