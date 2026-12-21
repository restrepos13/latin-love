import crypto from "crypto";
import { env } from "../config/env";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;

function deriveKey(): Buffer {
  // TWO_FACTOR_ENCRYPTION_KEY es un string arbitrario (>=32 caracteres, no
  // necesariamente 32 bytes exactos) — se deriva a una llave AES-256 real de
  // 32 bytes con SHA-256, igual que cualquier "passphrase -> key" simple.
  return crypto.createHash("sha256").update(env.TWO_FACTOR_ENCRYPTION_KEY as string).digest();
}

// Formato de una sola columna, cada parte en base64: "iv:authTag:ciphertext".
// Evita tres columnas separadas en el modelo User por un dato que solo se
// usa junto — ver el comentario en schema.prisma sobre por qué esto va
// cifrado (a diferencia de los códigos OTP, que son de un solo uso y
// vencen en 15 min, un secreto TOTP es una llave simétrica que no expira
// nunca).
export function encryptTwoFactorSecret(plainSecret: string): string {
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, deriveKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plainSecret, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptTwoFactorSecret(encrypted: string): string {
  const [ivB64, authTagB64, ciphertextB64] = encrypted.split(":");
  if (!ivB64 || !authTagB64 || !ciphertextB64) {
    throw new Error("Malformed encrypted 2FA secret");
  }
  const decipher = crypto.createDecipheriv(ALGORITHM, deriveKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(authTagB64, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextB64, "base64")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}
