import { z } from "zod";

export const eventInputSchema = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(2000),
  location: z.string().trim().min(1).max(150),
  startsAt: z.coerce.date(),
  imageUrl: z.string().trim().url().optional(),
  active: z.boolean().default(true),
  category: z.enum(["SOLTEROS", "DIVORCIADOS", "AMISTAD", "NEGOCIOS"]).optional(),
  country: z.string().trim().max(100).optional(),
  capacity: z.coerce.number().int().positive().optional(),
});
export type EventInput = z.infer<typeof eventInputSchema>;
