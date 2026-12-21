import { z } from "zod";

// Normalizado en un solo lugar y reusado en todos los schemas de acá — sin
// esto, "User@Gmail.com" y "user@gmail.com" se tratan como cuentas distintas
// en todo el sistema (incluida la vinculación con Google, que sí compara en
// minúsculas), lo que puede duplicar cuentas para la misma persona.
const emailSchema = z.string().trim().toLowerCase().email();

export const registerSchema = z.object({
  email: emailSchema,
  password: z.string().min(8),
  // Texto libre capturado del lado del cliente (utm_source, referrer, o
  // "direct") — se acota en longitud porque viaja tal cual a un campo de
  // solo lectura en el panel de analíticas, nunca se usa en una consulta ni
  // se interpreta como código.
  source: z.string().trim().max(100).optional(),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export const verifyOtpSchema = z.object({
  email: emailSchema,
  code: z.string().length(6),
});

export const requestPasswordResetSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  email: emailSchema,
  code: z.string().length(6),
  password: z.string().min(8),
});

// code acepta tanto un TOTP de 6 dígitos como un código de respaldo más
// largo — /auth/staff-login/2fa intenta ambos formatos, no hace falta que el
// cliente distinga cuál está mandando.
export const staffTwoFactorLoginSchema = z.object({
  pendingToken: z.string().min(1),
  code: z.string().trim().min(6).max(12),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
