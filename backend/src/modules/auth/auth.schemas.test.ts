import { describe, expect, it } from "vitest";
import {
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  resendVerificationSchema,
  resetPasswordSchema,
} from "./auth.schemas";

describe("registerSchema", () => {
  it("accepts a valid email and an 8+ char password", () => {
    const result = registerSchema.parse({ email: "user@example.com", password: "longenough" });
    expect(result.email).toBe("user@example.com");
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(() => registerSchema.parse({ email: "user@example.com", password: "short1" })).toThrow();
  });

  it("rejects an invalid email", () => {
    expect(() => registerSchema.parse({ email: "not-an-email", password: "longenough" })).toThrow();
  });
});

describe("loginSchema", () => {
  it("accepts a password with just 1 character (asymmetric with registerSchema)", () => {
    const result = loginSchema.parse({ email: "user@example.com", password: "x" });
    expect(result.password).toBe("x");
  });

  it("rejects an empty password", () => {
    expect(() => loginSchema.parse({ email: "user@example.com", password: "" })).toThrow();
  });
});

describe("resendVerificationSchema", () => {
  it("requires a valid email", () => {
    expect(() => resendVerificationSchema.parse({ email: "nope" })).toThrow();
    expect(resendVerificationSchema.parse({ email: "user@example.com" }).email).toBe("user@example.com");
  });
});

describe("requestPasswordResetSchema", () => {
  it("requires a valid email", () => {
    expect(() => requestPasswordResetSchema.parse({ email: "nope" })).toThrow();
    expect(requestPasswordResetSchema.parse({ email: "user@example.com" }).email).toBe(
      "user@example.com"
    );
  });
});

describe("resetPasswordSchema", () => {
  it("accepts a valid 6-digit code and 8+ char password", () => {
    const result = resetPasswordSchema.parse({
      email: "user@example.com",
      code: "123456",
      password: "longenough",
    });
    expect(result.code).toBe("123456");
  });

  it("rejects a code that isn't exactly 6 characters", () => {
    expect(() =>
      resetPasswordSchema.parse({ email: "user@example.com", code: "12345", password: "longenough" })
    ).toThrow();
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(() =>
      resetPasswordSchema.parse({ email: "user@example.com", code: "123456", password: "short1" })
    ).toThrow();
  });
});
