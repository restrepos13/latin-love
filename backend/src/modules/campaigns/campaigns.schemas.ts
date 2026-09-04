import { z } from "zod";

export const templateCategorySchema = z.enum([
  "ANNOUNCEMENT",
  "PROMOTION",
  "REMINDER",
  "PLATFORM_UPDATE",
  "OTHER",
]);

export const emailTemplateInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: templateCategorySchema,
  subject: z.string().trim().min(1).max(150),
  heading: z.string().trim().min(1).max(150),
  bodyParagraphs: z.array(z.string().trim().min(1)).min(1).max(6),
  ctaLabel: z.string().trim().min(1).max(40).optional(),
  ctaUrl: z.string().trim().url().optional(),
});

export const campaignEmailGenerateRequestSchema = z.object({
  description: z.string().trim().min(1).max(1000),
  category: templateCategorySchema,
});

// Le pedimos al modelo contenido estructurado (encabezado + párrafos), nunca
// HTML crudo — el HTML final siempre lo arma emailTemplates.ts, así la salida
// del modelo no puede romper el layout ni colar markup inesperado.
export const campaignEmailGenerateResponseSchema = z.object({
  subject: z.string().min(1).max(150),
  heading: z.string().min(1).max(150),
  bodyParagraphs: z.array(z.string().min(1)).min(1).max(6),
  ctaLabel: z.string().min(1).max(40).optional(),
  ctaUrl: z.string().url().optional(),
});

export type CampaignEmailGenerateResult = z.infer<typeof campaignEmailGenerateResponseSchema>;

// Todos los filtros son opcionales y se combinan con AND — ausente = sin
// restricción en esa dimensión. `undefined` en vez de un objeto vacío
// significa "todos los usuarios elegibles", el comportamiento de siempre.
export const audienceFilterSchema = z.object({
  genders: z.array(z.enum(["MALE", "FEMALE", "TRANS", "OTHER"])).min(1).optional(),
  minMatches: z.coerce.number().int().min(0).optional(),
  maxMatches: z.coerce.number().int().min(0).optional(),
  npcUserId: z.string().optional(),
});

export const audienceCountRequestSchema = z.object({
  channel: z.enum(["EMAIL", "WHATSAPP"]),
  audience: audienceFilterSchema.optional(),
});

export const createCampaignSchema = z.object({
  name: z.string().trim().min(1).max(120),
  channel: z.enum(["EMAIL", "WHATSAPP"]),
  sendRatePerMinute: z.coerce.number().int().positive().max(600).default(60),
  audience: audienceFilterSchema.optional(),
  // EMAIL
  templateId: z.string().optional(),
  subject: z.string().trim().min(1).max(150).optional(),
  heading: z.string().trim().min(1).max(150).optional(),
  bodyParagraphs: z.array(z.string().trim().min(1)).max(6).optional(),
  ctaLabel: z.string().trim().min(1).max(40).optional(),
  ctaUrl: z.string().trim().url().optional(),
  // WHATSAPP
  whatsappTemplateSid: z.string().trim().min(1).optional(),
  whatsappVariables: z.record(z.string(), z.string()).optional(),
});
