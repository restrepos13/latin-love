import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";
import { errorHandler, HttpError } from "./errorHandler";

function mockRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res as unknown as Response;
}

describe("errorHandler", () => {
  it("maps ZodError to 400 with the validation issues", () => {
    const res = mockRes();
    let zodError: ZodError;
    try {
      z.object({ email: z.string().email() }).parse({ email: "not-an-email" });
      throw new Error("expected parse to throw");
    } catch (err) {
      zodError = err as ZodError;
    }

    errorHandler(zodError, {} as Request, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: "Validation failed", issues: zodError.issues });
  });

  it("maps HttpError to its configured status and message", () => {
    const res = mockRes();

    errorHandler(new HttpError(409, "Email already registered"), {} as Request, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ message: "Email already registered", code: undefined });
  });

  it("maps unknown errors to 500 without leaking details", () => {
    const res = mockRes();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    errorHandler(new Error("boom"), {} as Request, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ message: "Internal server error" });
    consoleSpy.mockRestore();
  });

  it("maps a third-party http-errors-style 4xx (e.g. body-parser's 413) to its real status, not 500", () => {
    const res = mockRes();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const payloadTooLarge = Object.assign(new Error("request entity too large"), { status: 413 });
    errorHandler(payloadTooLarge, {} as Request, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(413);
    expect(res.json).toHaveBeenCalledWith({ message: "request entity too large" });
    // A 4xx from a misbehaving client is not a server bug — it must never hit
    // console.error/ErrorLog the way a genuine 500 does.
    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("still logs and defaults to 500 for a genuine unexpected 5xx-shaped error", () => {
    const res = mockRes();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const dbError = Object.assign(new Error("connection terminated"), { statusCode: 503 });
    errorHandler(dbError, {} as Request, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ message: "Internal server error" });
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
