import { createHmac, timingSafeEqual } from "crypto";
import { env } from "../config/env";

// Sin expiración a propósito — alguien debe poder desuscribirse de un correo
// de campaña de hace un año igual que de uno de ayer. Comparación en tiempo
// constante como en otp.ts (chequeo de longitud antes de timingSafeEqual,
// que exige buffers del mismo tamaño o lanza).
export function signUnsubscribeToken(userId: string): string {
  return createHmac("sha256", env.UNSUBSCRIBE_SECRET).update(userId).digest("hex");
}

export function verifyUnsubscribeToken(userId: string, token: string): boolean {
  const expected = Buffer.from(signUnsubscribeToken(userId));
  const actual = Buffer.from(token);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}
