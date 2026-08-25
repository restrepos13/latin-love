import { NextFunction, Request, Response } from "express";
import type { UserRole } from "../lib/jwt";

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.userRole || !roles.includes(req.userRole)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    return next();
  };
}
