import crypto from "crypto";

export function generateOtpCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

// Comparación en tiempo constante — un `!==` normal corta en el primer
// carácter distinto, lo que en teoría deja un canal de tiempo para adivinar el
// código dígito por dígito. Ambos códigos son siempre de 6 dígitos, así que el
// tamaño nunca es el dato que se filtra.
export function otpCodeMatches(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
