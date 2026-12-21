import { describe, expect, it } from "vitest";
import { decryptTwoFactorSecret, encryptTwoFactorSecret } from "./twoFactorSecret";

describe("twoFactorSecret encrypt/decrypt", () => {
  it("round-trips a TOTP secret", () => {
    const secret = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptTwoFactorSecret(secret);
    expect(decryptTwoFactorSecret(encrypted)).toBe(secret);
  });

  it("produces a different ciphertext each time (random IV)", () => {
    const secret = "JBSWY3DPEHPK3PXP";
    expect(encryptTwoFactorSecret(secret)).not.toBe(encryptTwoFactorSecret(secret));
  });

  it("stores as iv:authTag:ciphertext, all base64", () => {
    const encrypted = encryptTwoFactorSecret("JBSWY3DPEHPK3PXP");
    const parts = encrypted.split(":");
    expect(parts).toHaveLength(3);
    for (const part of parts) {
      expect(() => Buffer.from(part, "base64")).not.toThrow();
    }
  });

  it("rejects a tampered ciphertext (auth tag mismatch)", () => {
    const encrypted = encryptTwoFactorSecret("JBSWY3DPEHPK3PXP");
    const [iv, authTag, ciphertext] = encrypted.split(":");
    const tampered = `${iv}:${authTag}:${ciphertext.slice(0, -4)}${"A".repeat(4)}`;
    expect(() => decryptTwoFactorSecret(tampered)).toThrow();
  });

  it("throws on a malformed string", () => {
    expect(() => decryptTwoFactorSecret("not-the-right-format")).toThrow();
  });
});
