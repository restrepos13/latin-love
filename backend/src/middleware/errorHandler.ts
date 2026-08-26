import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { prisma } from "../lib/prisma";

export class HttpError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Solo para errores 500 no anticipados (bugs reales) — nunca bloquea ni puede
// hacer fallar la respuesta al cliente: es fire-and-forget con su propio catch,
// así que un problema de base de datos acá jamás se propaga.
function persistErrorLog(err: unknown, req: Request): void {
  void prisma.errorLog
    .create({
      data: {
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? (err.stack ?? null) : null,
        path: req.path ?? null,
        method: req.method ?? null,
        userId: req.userId ?? null,
      },
    })
    .catch(() => {});
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ message: "Validation failed", issues: err.issues });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, code: err.code });
  }

  console.error(err);
  persistErrorLog(err, req);
  return res.status(500).json({ message: "Internal server error" });
}
