import { describe, expect, it } from "vitest";
import { generateOtpCode, otpCodeMatches } from "./otp";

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

describe("otpCodeMatches", () => {
  it("returns true for identical codes", () => {
    expect(otpCodeMatches("123456", "123456")).toBe(true);
  });

  it("returns false for different codes of the same length", () => {
    expect(otpCodeMatches("123456", "654321")).toBe(false);
  });

  it("returns false for codes of different length instead of throwing", () => {
    expect(otpCodeMatches("123", "123456")).toBe(false);
  });
});
