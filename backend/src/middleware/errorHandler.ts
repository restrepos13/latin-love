import { createHash } from "crypto";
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

// Identifica "el mismo bug" sin usar el mensaje/stack crudo como clave (no
// tienen tope de tamaño, y dos bugs distintos pueden compartir un mensaje
// genérico en la misma ruta) — path + method + el primer frame real del
// stack (la línea 0 suele ser solo "Error: <mensaje>", así que se toma la 1).
function computeFingerprint(err: unknown, req: Request): string {
  const path = req.path ?? "";
  const method = req.method ?? "";
  const message = err instanceof Error ? err.message : String(err);
  const stackLine = err instanceof Error ? err.stack?.split("\n")[1]?.trim() : undefined;
  return createHash("sha256").update(`${method} ${path} ${stackLine ?? message}`).digest("hex");
}

// Solo para errores 500 no anticipados (bugs reales) — nunca bloquea ni puede
// hacer fallar la respuesta al cliente: es fire-and-forget con su propio catch,
// así que un problema de base de datos acá jamás se propaga. Es un upsert por
// fingerprint, no un create — la misma falla ocurriendo muchas veces suma un
// contador en una sola fila en vez de inundar la bitácora con duplicados.
function persistErrorLog(err: unknown, req: Request): void {
  const fingerprint = computeFingerprint(err, req);
  void prisma.errorLog
    .upsert({
      where: { fingerprint },
      create: {
        fingerprint,
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? (err.stack ?? null) : null,
        path: req.path ?? null,
        method: req.method ?? null,
        userId: req.userId ?? null,
      },
      // Si estaba RESOLVED/IGNORED y vuelve a pasar, no estaba resuelto de
      // verdad — vuelve a OPEN.
      update: { occurrenceCount: { increment: 1 }, lastSeenAt: new Date(), status: "OPEN" },
    })
    .catch(() => {});
}

// Middleware de terceros (body-parser/raw-body al exceder el límite de tamaño
// del body, por ejemplo — 413) lanzan errores con forma "http-errors" (una
// propiedad status/statusCode numérica en 4xx) que no son ni ZodError ni
// nuestro propio HttpError. Sin este chequeo, cualquiera de esos caía al
// branch genérico de abajo: el cliente recibía un 500 engañoso en vez del
// código real, Y quedaba guardado en ErrorLog como si fuera un bug de
// verdad — un límite de tamaño de petición no es un bug, es un cliente mal
// comportado.
function statusOf(err: unknown): number | undefined {
  if (err && typeof err === "object") {
    const status = (err as { status?: unknown; statusCode?: unknown }).status ??
      (err as { statusCode?: unknown }).statusCode;
    if (typeof status === "number" && status >= 400 && status < 600) return status;
  }
  return undefined;
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ message: "Validation failed", issues: err.issues });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, code: err.code });
  }

  const knownStatus = statusOf(err);
  if (knownStatus && knownStatus < 500) {
    const message = err instanceof Error ? err.message : "Request error";
    return res.status(knownStatus).json({ message });
  }

  console.error(err);
  persistErrorLog(err, req);
  return res.status(knownStatus ?? 500).json({ message: "Internal server error" });
}
