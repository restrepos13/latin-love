import { describe, expect, it } from "vitest";
import { isRetryable } from "./httpRetry";

describe("isRetryable", () => {
  it("retries on 429 and any 5xx", () => {
    expect(isRetryable({ statusCode: 429 })).toBe(true);
    expect(isRetryable({ statusCode: 500 })).toBe(true);
    expect(isRetryable({ statusCode: 503 })).toBe(true);
    expect(isRetryable({ status: 502 })).toBe(true);
  });

  it("treats any other 4xx as terminal", () => {
    expect(isRetryable({ statusCode: 400 })).toBe(false);
    expect(isRetryable({ statusCode: 401 })).toBe(false);
    expect(isRetryable({ statusCode: 404 })).toBe(false);
  });

  it("retries when the error has no recognizable status (network failure, etc.)", () => {
    expect(isRetryable(new Error("fetch failed"))).toBe(true);
    expect(isRetryable("plain string error")).toBe(true);
    expect(isRetryable(undefined)).toBe(true);
    expect(isRetryable(null)).toBe(true);
  });

  it("prefers statusCode over status when both are present", () => {
    expect(isRetryable({ statusCode: 400, status: 500 })).toBe(false);
  });
});
