import { describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "./jwt";

describe("jwt", () => {
  it("round-trips an access token", () => {
    const token = signAccessToken("user-1", "ADMIN");
    const payload = verifyAccessToken(token);

    expect(payload.userId).toBe("user-1");
    expect(payload.role).toBe("ADMIN");
  });

  it("round-trips a refresh token, including its tokenVersion", () => {
    const token = signRefreshToken("user-1", 3);
    const payload = verifyRefreshToken(token);

    expect(payload.userId).toBe("user-1");
    expect(payload.tokenVersion).toBe(3);
  });

  it("rejects an access token verified as a refresh token (wrong secret)", () => {
    const accessToken = signAccessToken("user-1", "USER");
    expect(() => verifyRefreshToken(accessToken)).toThrow();
  });

  it("rejects a tampered token", () => {
    const token = signAccessToken("user-1", "USER");
    expect(() => verifyAccessToken(`${token}tampered`)).toThrow();
  });

  it("rejects a refresh-shaped payload even when it's signed with the access secret", () => {
    // Cubre el escenario que motiva el claim `type`: si JWT_ACCESS_SECRET y
    // JWT_REFRESH_SECRET llegaran a coincidir por error de configuración, la
    // firma por sí sola ya no alcanzaría para distinguir un token de otro.
    const refreshShapedToken = jwt.sign(
      { userId: "user-1", tokenVersion: 0, type: "refresh" },
      env.JWT_ACCESS_SECRET,
      { expiresIn: 60 }
    );

    expect(() => verifyAccessToken(refreshShapedToken)).toThrow("Invalid token type");
  });
});
