import { describe, expect, it } from "vitest";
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

  it("round-trips a refresh token", () => {
    const token = signRefreshToken("user-1");
    const payload = verifyRefreshToken(token);

    expect(payload.userId).toBe("user-1");
  });

  it("rejects an access token verified as a refresh token (wrong secret)", () => {
    const accessToken = signAccessToken("user-1", "USER");
    expect(() => verifyRefreshToken(accessToken)).toThrow();
  });

  it("rejects a tampered token", () => {
    const token = signAccessToken("user-1", "USER");
    expect(() => verifyAccessToken(`${token}tampered`)).toThrow();
  });
});
