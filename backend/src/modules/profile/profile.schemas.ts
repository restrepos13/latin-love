import { z } from "zod";

export const upsertProfileSchema = z.object({
  name: z.string().min(1),
  birthdate: z.coerce.date(),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]),
  bio: z.string().optional(),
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
});

export type UpsertProfileInput = z.infer<typeof upsertProfileSchema>;
