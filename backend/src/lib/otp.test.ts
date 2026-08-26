import { describe, expect, it } from "vitest";
import { generateOtpCode } from "./otp";

describe("generateOtpCode", () => {
  it("returns a 6-digit numeric string", () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
  });

  it("produces different codes across calls", () => {
    const codes = new Set(Array.from({ length: 20 }, () => generateOtpCode()));
    expect(codes.size).toBeGreaterThan(1);
  });
});
