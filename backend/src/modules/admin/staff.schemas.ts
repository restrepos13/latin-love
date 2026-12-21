import { z } from "zod";

// Nunca "USER" acá — invitar a alguien es siempre para darle acceso al panel
// interno. Bajar a alguien a USER (quitarle el acceso sin borrar la cuenta)
// es una acción distinta, ver staffRoleChangeSchema.
export const staffInviteRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["ADMIN", "DEV"]),
});

// A diferencia de la invitación, cambiar el rol de alguien que YA es staff sí
// admite bajarlo a "USER" — es la forma de quitarle acceso al panel sin
// borrar la cuenta ni su historial.
export const staffRoleChangeSchema = z.object({
  role: z.enum(["USER", "ADMIN", "DEV"]),
});

export const acceptStaffInviteSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8),
});

export const twoFactorConfirmSchema = z.object({
  code: z.string().trim().length(6),
});

// Reautenticación completa (contraseña + código) antes de apagar 2FA o
// regenerar los códigos de respaldo — una sesión robada no debe poder
// desactivar la protección en silencio.
export const twoFactorReauthSchema = z.object({
  password: z.string().min(1),
  code: z.string().trim().min(6).max(12),
});
