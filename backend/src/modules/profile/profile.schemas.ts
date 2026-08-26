import { z } from "zod";
import { isValidCountryName } from "../../lib/countries";

const MIN_AGE = 18;

export function isAtLeastMinAge(birthdate: Date, now: Date = new Date()): boolean {
  const minBirthdate = new Date(now.getFullYear() - MIN_AGE, now.getMonth(), now.getDate());
  return birthdate <= minBirthdate;
}

export const upsertProfileSchema = z.object({
  name: z.string().min(1),
  birthdate: z.coerce.date().refine(isAtLeastMinAge, { message: "Debes tener al menos 18 años" }),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]),
  bio: z.string().optional(),
  country: z.string().refine(isValidCountryName, { message: "País no reconocido" }).optional(),
  city: z.string().min(1).max(100).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  preferredGenders: z.array(z.enum(["MALE", "FEMALE", "OTHER"])).default([]),
  minAge: z.number().int().min(18).default(18),
  maxAge: z.number().int().max(99).default(99),
  maxDistanceKm: z.number().int().positive().default(50),
  interestIds: z.array(z.string()).max(15).default([]),
  customTags: z
    .array(z.string().trim().min(1).max(30))
    .max(10)
    .default([]),
  intentions: z
    .array(z.enum(["RELATIONSHIP", "CASUAL", "INTERCULTURAL", "NEW_EXPERIENCES"]))
    .default([]),
});

export type UpsertProfileInput = z.infer<typeof upsertProfileSchema>;
