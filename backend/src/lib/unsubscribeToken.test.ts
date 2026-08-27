import { describe, expect, it } from "vitest";
import { signUnsubscribeToken, verifyUnsubscribeToken } from "./unsubscribeToken";

describe("unsubscribeToken", () => {
  it("verifies a token signed for the same user", () => {
    const token = signUnsubscribeToken("user-1");
    expect(verifyUnsubscribeToken("user-1", token)).toBe(true);
  });

  it("rejects a token signed for a different user", () => {
    const token = signUnsubscribeToken("user-1");
    expect(verifyUnsubscribeToken("user-2", token)).toBe(false);
  });

  it("rejects a tampered token instead of throwing", () => {
    const token = signUnsubscribeToken("user-1");
    expect(verifyUnsubscribeToken("user-1", `${token}extra`)).toBe(false);
    expect(verifyUnsubscribeToken("user-1", token.slice(0, -2))).toBe(false);
  });

  it("is deterministic for the same user", () => {
    expect(signUnsubscribeToken("user-1")).toBe(signUnsubscribeToken("user-1"));
  });
});
