import { z } from "zod";
import { isValidCountryName } from "../../lib/countries";

const MIN_AGE = 18;

function isAtLeastMinAge(birthdate: Date, now: Date = new Date()): boolean {
  const minBirthdate = new Date(now.getFullYear() - MIN_AGE, now.getMonth(), now.getDate());
  return birthdate <= minBirthdate;
}

export const npcProfileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  birthdate: z.coerce.date().refine(isAtLeastMinAge, { message: "El personaje debe tener al menos 18 años" }),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]),
  bio: z.string().trim().max(500).optional(),
  country: z.string().refine(isValidCountryName, { message: "País no reconocido" }).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  interestIds: z.array(z.string()).max(15).default([]),
  customTags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),

  archetype: z.string().trim().max(60).optional(),
  personality: z.string().trim().max(1000).optional(),
  backstory: z.string().trim().max(2000).optional(),
  motivation: z.string().trim().max(1000).optional(),
  secrets: z.string().trim().max(1000).optional(),

  systemPrompt: z.string().trim().min(1).max(4000),
  replyDelayMinMs: z.coerce.number().int().min(0).max(600_000).default(2000),
  replyDelayMaxMs: z.coerce.number().int().min(0).max(600_000).default(6000),
  active: z.coerce.boolean().default(true),
});

export type NpcProfileInput = z.infer<typeof npcProfileSchema>;
