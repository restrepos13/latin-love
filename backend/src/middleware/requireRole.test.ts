import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { requireRole } from "./requireRole";

function mockRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res as unknown as Response;
}

describe("requireRole", () => {
  it("calls next() when the user has an allowed role", () => {
    const req = { userRole: "ADMIN" } as unknown as Request;
    const res = mockRes();
    const next = vi.fn();

    requireRole("ADMIN", "DEV")(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("responds 403 when the user's role is not allowed", () => {
    const req = { userRole: "USER" } as unknown as Request;
    const res = mockRes();
    const next = vi.fn();

    requireRole("ADMIN", "DEV")(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: "Forbidden" });
  });

  it("responds 403 when there is no userRole at all", () => {
    const req = {} as unknown as Request;
    const res = mockRes();
    const next = vi.fn();

    requireRole("ADMIN")(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
