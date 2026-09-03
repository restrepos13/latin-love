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
