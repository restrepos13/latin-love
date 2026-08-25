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
});
