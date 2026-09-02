import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { requireSaraServiceKey, serviceKeyMatches } from "./requireSaraServiceKey";

describe("serviceKeyMatches", () => {
  it("returns true for two identical strings", () => {
    expect(serviceKeyMatches("secret-value-123", "secret-value-123")).toBe(true);
  });

  it("returns false for two different strings of the same length", () => {
    expect(serviceKeyMatches("secret-value-123", "secret-value-456")).toBe(false);
  });

  it("returns false for strings of different lengths, without throwing", () => {
    // timingSafeEqual lanza si los buffers no miden lo mismo — el chequeo de
    // longitud antes de compararlos existe justo para este caso.
    expect(() => serviceKeyMatches("short", "a-much-longer-candidate-value")).not.toThrow();
    expect(serviceKeyMatches("short", "a-much-longer-candidate-value")).toBe(false);
  });

  it("returns false when either side is empty", () => {
    expect(serviceKeyMatches("", "non-empty")).toBe(false);
    expect(serviceKeyMatches("non-empty", "")).toBe(false);
  });
});

describe("requireSaraServiceKey", () => {
  function mockRes() {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    return res as unknown as Response;
  }

  it("fails closed with 503 when SARA_SERVICE_API_KEY isn't configured (no key in test env)", () => {
    // Sin la variable de entorno puesta, saraIntegrationEnabled es false —
    // el endpoint debe rechazar TODO, incluida una llamada con un header de
    // autorización que a simple vista parece válido.
    const req = { headers: { authorization: "Bearer whatever" } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn();

    requireSaraServiceKey(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(503);
  });
});
