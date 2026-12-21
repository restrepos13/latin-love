import jwt from "jsonwebtoken";
import { env } from "../config/env";

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
// Una cuenta ADMIN/DEV puede actuar sobre cualquier usuario — si un refresh
// token de staff llega a filtrarse, vale la pena que la ventana de exposición
// sea mucho más corta que la de una cuenta normal, incluso si nunca vuelve a
// iniciar sesión por su cuenta.
export const STAFF_REFRESH_TOKEN_TTL_SECONDS = 24 * 60 * 60;

export type UserRole = "USER" | "ADMIN" | "DEV";

export interface AccessTokenPayload {
  userId: string;
  role: UserRole;
  type: "access";
}

export interface RefreshTokenPayload {
  userId: string;
  tokenVersion: number;
  type: "refresh";
}

// Emitido por POST /auth/staff-login cuando la contraseña es correcta pero
// falta el segundo factor — autoriza exactamente una cosa (mandar un código
// a POST /auth/staff-login/2fa para ESE login en curso), nada más. Payload
// mínimo a propósito: solo el userId, nada que sea útil si se filtra en un
// log por accidente.
export interface Staff2FAPendingPayload {
  userId: string;
  type: "2fa_pending";
}

const STAFF_2FA_PENDING_TTL_SECONDS = 5 * 60;

export function signAccessToken(userId: string, role: UserRole): string {
  return jwt.sign({ userId, role, type: "access" }, env.JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

// tokenVersion se compara contra User.tokenVersion en /auth/refresh — logout y
// reset de contraseña incrementan ese contador, lo que invalida de una vez
// cualquier refresh token emitido antes (incluido uno robado que el atacante
// todavía tenga), sin necesidad de una lista de tokens revocados aparte.
export function signRefreshToken(
  userId: string,
  tokenVersion: number,
  ttlSeconds: number = REFRESH_TOKEN_TTL_SECONDS
): string {
  return jwt.sign({ userId, tokenVersion, type: "refresh" }, env.JWT_REFRESH_SECRET, {
    expiresIn: ttlSeconds,
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  // Si JWT_ACCESS_SECRET y JWT_REFRESH_SECRET llegaran a coincidir por error de
  // configuración, este chequeo es lo que evita que un refresh token sirva donde
  // se espera uno de acceso.
  if (payload.type !== "access") throw new Error("Invalid token type");
  return payload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  if (payload.type !== "refresh") throw new Error("Invalid token type");
  return payload;
}

// Secreto PROPIO (STAFF_2FA_PENDING_SECRET), no JWT_ACCESS_SECRET — mismo
// motivo que access/refresh están separados: si un futuro cambio en
// verifyAccessToken debilitara el chequeo de `type`, un secreto compartido
// convertiría un token de "falta 2FA" en uno de acceso real.
export function signStaff2FAPendingToken(userId: string): string {
  return jwt.sign({ userId, type: "2fa_pending" }, env.STAFF_2FA_PENDING_SECRET, {
    expiresIn: STAFF_2FA_PENDING_TTL_SECONDS,
  });
}

export function verifyStaff2FAPendingToken(token: string): Staff2FAPendingPayload {
  const payload = jwt.verify(token, env.STAFF_2FA_PENDING_SECRET) as Staff2FAPendingPayload;
  if (payload.type !== "2fa_pending") throw new Error("Invalid token type");
  return payload;
}

export const REFRESH_COOKIE_NAME = "refreshToken";
export const REFRESH_COOKIE_MAX_AGE_MS = REFRESH_TOKEN_TTL_SECONDS * 1000;
export const STAFF_REFRESH_COOKIE_MAX_AGE_MS = STAFF_REFRESH_TOKEN_TTL_SECONDS * 1000;
