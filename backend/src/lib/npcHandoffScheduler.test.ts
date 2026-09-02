import { describe, expect, it } from "vitest";
import { isHandoffRetryable } from "./npcHandoffScheduler";

describe("isHandoffRetryable", () => {
  it("retries 429 and 5xx, same as the shared isRetryable", () => {
    expect(isHandoffRetryable({ statusCode: 429 })).toBe(true);
    expect(isHandoffRetryable({ statusCode: 500 })).toBe(true);
    expect(isHandoffRetryable({ statusCode: 503 })).toBe(true);
  });

  // La razón de que exista este wrapper en vez de solo usar isRetryable: Sara
  // usa 409 "handoff_in_progress" para "todavía no, esperá" — no es un fallo
  // definitivo, aunque el helper genérico (compartido con campaignSender.ts,
  // donde un 409 puede significar otra cosa) lo trate como terminal.
  it("retries 409 (handoff_in_progress), unlike the generic isRetryable", () => {
    expect(isHandoffRetryable({ statusCode: 409 })).toBe(true);
  });

  it("does not retry other 4xx errors (payload rejected, bad credential)", () => {
    expect(isHandoffRetryable({ statusCode: 400 })).toBe(false);
    expect(isHandoffRetryable({ statusCode: 401 })).toBe(false);
    expect(isHandoffRetryable({ statusCode: 404 })).toBe(false);
  });

  it("retries an error with no recognizable status (network failure, timeout/abort)", () => {
    expect(isHandoffRetryable(new Error("network error"))).toBe(true);
    expect(isHandoffRetryable(new DOMException("aborted", "TimeoutError"))).toBe(true);
  });
});
