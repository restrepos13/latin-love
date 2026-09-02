import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { env, saraIntegrationEnabled } from "../config/env";

// Comparación en tiempo constante — mismo criterio que otpCodeMatches
// (lib/otp.ts) y verifyUnsubscribeToken (lib/unsubscribeToken.ts): un `!==`
// normal corta en el primer byte distinto, lo que deja un canal de tiempo
// para adivinar la credencial byte a byte contra un endpoint expuesto a
// internet. timingSafeEqual exige buffers del mismo largo o lanza, por eso
// el chequeo de longitud va antes.
export function serviceKeyMatches(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Gate service-to-service para la integración con Sara — a propósito
 * separado de requireAuth/requireRole (esos verifican un JWT de una persona
 * con sesión iniciada; esto verifica un secreto compartido que sostiene un
 * servidor, sin usuario ni sesión detrás). Nunca montar esto bajo /admin: se
 * vería como "otro rol más" cuando en realidad es un mecanismo de confianza
 * completamente distinto.
 */
export function requireSaraServiceKey(req: Request, res: Response, next: NextFunction) {
  if (!saraIntegrationEnabled) {
    // Fallar cerrado: sin credencial configurada, el endpoint no existe para
    // nadie — nunca "abierto por defecto" porque a alguien se le olvidó
    // poner la variable de entorno.
    return res.status(503).json({ message: "La integración con Sara no está configurada en este entorno." });
  }

  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    // Único rastro de un intento fallido contra este endpoint — sin esto, un
    // ataque de fuerza bruta contra la credencial (distribuido entre varias
    // IPs para esquivar el rate limit por IP de sara.router.ts) no dejaría
    // ninguna señal en ningún lado.
    console.warn(`[sara-integration] request sin credencial desde ${req.ip}`);
    return res.status(401).json({ message: "Missing service credential" });
  }

  const candidate = header.slice("Bearer ".length);
  if (!serviceKeyMatches(candidate, env.SARA_SERVICE_API_KEY as string)) {
    console.warn(`[sara-integration] credencial inválida desde ${req.ip}`);
    return res.status(401).json({ message: "Invalid service credential" });
  }

  return next();
}
