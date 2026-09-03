import { z } from "zod";
import { isValidCountryName } from "../../lib/countries";
import { isValidLanguageCode } from "../../lib/languages";

const MIN_AGE = 18;
const LEVEL_0_5 = z.number().int().min(0).max(5);

// Rango de edad para bots decorativos (solo bio+fotos, nunca conversan) —
// distinto del mínimo general de MIN_AGE: acá también hay un tope máximo,
// para que la foto que se le elija después siga siendo creíble.
export const DECORATIVE_BOT_MIN_AGE = 18;
export const DECORATIVE_BOT_MAX_AGE = 40;

// Para los campos de lista de texto libre de la IA (lifeGoals, fears, ...):
// filtra en vez de rechazar. Antes suggestionTargetSchema aceptaba estos
// campos sin ningún tope de longitud por elemento, mientras que
// npcProfileSchema (el que de verdad valida al guardar) sí los limita —
// una sugerencia de la IA con un solo elemento largo pasaba el chequeo acá y
// solo fallaba al hacer clic en "Crear personaje", con un mensaje que ni
// decía cuál de los elementos era el problema. Filtrar el elemento largo acá
// (en vez de fallar el array completo) es consistente con el resto de esta
// función: un campo con un problema no debe tirar los demás a la basura.
function boundedStringArray(maxItemLength: number) {
  return z
    .array(z.string().trim())
    .transform((items) => items.filter((item) => item.length > 0 && item.length <= maxItemLength));
}

// `birthdate` viene de un string "YYYY-MM-DD" parseado con `new Date(...)`,
// que el spec de JS interpreta como medianoche UTC — no medianoche local. Si
// los cortes de edad se arman con `new Date(y, m, d)` (que sí usa la zona
// local), en cualquier servidor con offset negativo (ej. America/Bogota,
// UTC-5) el corte queda ~5h "adelante" del nacimiento en la misma fecha
// calendario, y una fecha justo en el límite exacto de edad se rechaza por
// unas horas de diferencia que no tienen nada que ver con la edad real. Todo
// se construye en UTC acá para que ambos lados de la comparación usen la
// misma referencia sin importar la zona horaria del proceso.
function isAtLeastMinAge(birthdate: Date, now: Date = new Date()): boolean {
  const minBirthdate = new Date(Date.UTC(now.getUTCFullYear() - MIN_AGE, now.getUTCMonth(), now.getUTCDate()));
  return birthdate <= minBirthdate;
}

function isWithinAgeRange(birthdate: Date, minAge: number, maxAge: number, now: Date = new Date()): boolean {
  const youngestBirthdate = new Date(Date.UTC(now.getUTCFullYear() - minAge, now.getUTCMonth(), now.getUTCDate()));
  const oldestBirthdate = new Date(Date.UTC(now.getUTCFullYear() - maxAge, now.getUTCMonth(), now.getUTCDate()));
  return birthdate <= youngestBirthdate && birthdate >= oldestBirthdate;
}

const languageCodeSchema = z.string().refine(isValidLanguageCode, { message: "Idioma no reconocido" });

// 1. Estilo de conversación — 10 dimensiones 0-5 (3 = neutral, no hay "vacío" real
// para un nivel) + 1 enum. Todo el objeto tiene default({}) para que, si se omite
// por completo, cada campo interno aplique igual su propio default.
export const conversationStyleSchema = z
  .object({
    replyLength: z.enum(["short", "medium", "long"]).default("medium"),
    questionFrequency: LEVEL_0_5.default(3),
    emojiUsage: LEVEL_0_5.default(3),
    formality: LEVEL_0_5.default(3),
    sarcasm: LEVEL_0_5.default(3),
    spontaneity: LEVEL_0_5.default(3),
    energy: LEVEL_0_5.default(3),
    regionalSlang: LEVEL_0_5.default(3),
    abbreviations: LEVEL_0_5.default(3),
    jokeFrequency: LEVEL_0_5.default(3),
    topicInitiative: LEVEL_0_5.default(3),
  })
  .default({});
export type ConversationStyle = z.infer<typeof conversationStyleSchema>;

// 2. Gustos y desagrados — pares categoría + detalle (categorías libres, con
// chips sugeridos en el frontend, no un enum fijo: los ejemplos de "le gusta" y
// "no le gusta" ya usan categorías distintas entre sí).
export const categoryDetailItemSchema = z.object({
  category: z.string().trim().min(1).max(40),
  detail: z.string().trim().min(1).max(200),
});
export type CategoryDetailItem = z.infer<typeof categoryDetailItemSchema>;

// 3. Nivel de conocimiento por tema — 0 (no sabe nada) a 5 (experto/apasionado).
export const knowledgeTopicSchema = z.object({
  topic: z.string().trim().min(1).max(40),
  level: LEVEL_0_5,
});
export type KnowledgeTopic = z.infer<typeof knowledgeTopicSchema>;

// 8. Estilo de vida y horarios. Solo `chronotype` mueve comportamiento real
// (latencia de respuesta) — el resto es narrativo, alimenta el system prompt.
export const lifestyleSchema = z
  .object({
    workSchedule: z.string().trim().max(200).default(""),
    sleepSchedule: z.string().trim().max(200).default(""),
    daysOff: z.array(z.string().trim().min(1).max(20)).max(7).default([]),
    chronotype: z.enum(["early_bird", "night_owl", "flexible"]).default("flexible"),
    routines: z.string().trim().max(500).default(""),
  })
  .default({});
export type Lifestyle = z.infer<typeof lifestyleSchema>;

// 10. Apariencia narrativa — descriptiva, debe mantenerse consistente.
export const appearanceSchema = z
  .object({
    hair: z.string().trim().max(100).default(""),
    height: z.string().trim().max(50).default(""),
    style: z.string().trim().max(200).default(""),
    tattoos: z.string().trim().max(200).default(""),
    piercings: z.string().trim().max(200).default(""),
    distinctiveFeatures: z.string().trim().max(200).default(""),
    accessories: z.string().trim().max(200).default(""),
  })
  .default({});
export type Appearance = z.infer<typeof appearanceSchema>;

// 11. Red social inicial — narrativa (no vínculos reales a otros NPCs del sistema).
export const socialCircleEntrySchema = z.object({
  type: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300).default(""),
});
export type SocialCircleEntry = z.infer<typeof socialCircleEntrySchema>;

// 12. Evento definitorio.
export const definingEventSchema = z.object({
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).default(""),
});
export type DefiningEvent = z.infer<typeof definingEventSchema>;

export const npcProfileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  birthdate: z.coerce.date().refine(isAtLeastMinAge, { message: "El personaje debe tener al menos 18 años" }),
  gender: z.enum(["MALE", "FEMALE", "TRANS", "OTHER"]),
  bio: z.string().trim().max(500).optional(),
  // Vacío = "sin especificar", igual que el resto de campos .optional() de
  // este formulario — antes cualquier valor (incluido "") tenía que pasar
  // isValidCountryName, así que dejar el campo en blanco fallaba igual que
  // escribir un país inválido, con el mismo mensaje confuso.
  country: z.string().refine((value) => value === "" || isValidCountryName(value), { message: "País no reconocido" }).optional(),
  city: z.string().trim().max(100).optional(),
  interestIds: z.array(z.string()).max(15).default([]),
  customTags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  intentions: z
    .array(z.enum(["RELATIONSHIP", "CASUAL", "INTERCULTURAL", "NEW_EXPERIENCES"]))
    .default([]),
  primaryLanguage: languageCodeSchema.optional(),
  otherLanguages: z.array(languageCodeSchema).default([]),

  archetype: z.string().trim().max(60).optional(),
  personality: z.string().trim().max(1000).optional(),
  backstory: z.string().trim().max(2000).optional(),
  motivation: z.string().trim().max(1000).optional(),
  secrets: z.string().trim().max(1000).optional(),

  // 1-12: personalización avanzada.
  conversationStyle: conversationStyleSchema,
  likes: z.array(categoryDetailItemSchema).max(20).default([]),
  dislikes: z.array(categoryDetailItemSchema).max(20).default([]),
  knowledgeTopics: z.array(knowledgeTopicSchema).max(30).default([]),
  // Antes 80/60 — muy corto para una frase real (varios ejemplos que la
  // propia IA genera ya se pasaban por poco, ej. "Evitar relaciones
  // superficiales pero también presión de 'comprometerse rápido'" a 78).
  lifeGoals: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
  fears: z.array(z.string().trim().min(1).max(150)).max(8).default([]),
  insecurities: z.array(z.string().trim().min(1).max(150)).max(8).default([]),
  appGoals: z.array(z.string().trim().min(1).max(150)).max(8).default([]),
  boundaryTopics: z.array(z.string().trim().min(1).max(150)).max(8).default([]),
  discomfortTriggers: z.array(z.string().trim().min(1).max(150)).max(8).default([]),
  lifestyle: lifestyleSchema,
  mutableTraits: z.array(z.string().trim().min(1).max(150)).max(10).default([]),
  immutableTraits: z.array(z.string().trim().min(1).max(150)).max(10).default([]),
  appearance: appearanceSchema,
  socialCircle: z.array(socialCircleEntrySchema).max(15).default([]),
  definingEvents: z.array(definingEventSchema).max(15).default([]),

  systemPrompt: z.string().trim().min(1).max(4000),
  // Sin tope real — el único límite que queda es el rango de un Int de
  // Postgres (columna replyDelayMinMs/MaxMs en schema.prisma), no una
  // decisión de producto. Nadie va a poner de verdad un retraso de 24 días,
  // pero así no revienta la base de datos si alguien escribe un número
  // absurdo por error.
  replyDelayMinMs: z.coerce.number().int().min(0).max(2_147_483_647).default(2000),
  replyDelayMaxMs: z.coerce.number().int().min(0).max(2_147_483_647).default(6000),
  active: z.coerce.boolean().default(true),
  // FEATURED_MATCH: el único personaje real, hace match y chatea de verdad.
  // DECORATIVE_REJECT: solo bio+fotos, siempre rechaza después de una espera.
  matchBehavior: z.enum(["FEATURED_MATCH", "DECORATIVE_REJECT"]).default("DECORATIVE_REJECT"),

  // Número que este personaje entrega cuando ya confía en la persona. Va por
  // personaje porque va a haber varios bots maestros y cada uno necesita el
  // suyo. Cadena vacía = no tiene número y nunca lo dará.
  contactPhone: z.string().trim().max(30).default(""),
  // Confianza mínima (0-100) para estar dispuesto a darlo. La confianza es por
  // persona (ver NpcRelationship), así que este umbral se evalúa contra cada
  // conversación por separado.
  phoneTrustThreshold: z.coerce.number().int().min(0).max(100).default(50),
  // Código de 8 dígitos que el equipo de Sara asigna a este personaje (ver
  // docs/sara-integration.md) — nada que ver con nuestro id interno. Sin
  // esto, el traspaso de este personaje nunca puede entregarse con éxito.
  saraCharacterCode: z
    .string()
    .trim()
    .regex(/^\d{8}$/, "Debe ser exactamente 8 dígitos")
    .or(z.literal(""))
    .default(""),
});

export type NpcProfileInput = z.infer<typeof npcProfileSchema>;

// Asistente de creación con IA (Bedrock) — request laxo a propósito: el borrador
// puede estar a medio llenar (o completamente vacío, para generar un personaje
// nuevo de cero), así que nada de las validaciones estrictas de npcProfileSchema
// (edad mínima, systemPrompt requerido, etc.) aplican acá.
export const npcSuggestRequestSchema = z.object({
  // Texto libre que el dev pega con información real del personaje (ej. lo
  // que le contaron de la persona que lo inspira) — suggestNpcTraits lo trata
  // como fuente de verdad y mapea cada dato ahí al campo que corresponda, en
  // vez de solo generar contenido genérico a partir del borrador estructurado.
  freeformNotes: z.string().trim().max(4000).optional(),
  name: z.string().trim().max(60).optional(),
  gender: z.enum(["MALE", "FEMALE", "TRANS", "OTHER"]).optional(),
  archetype: z.string().trim().max(60).optional(),
  personality: z.string().trim().max(1000).optional(),
  backstory: z.string().trim().max(2000).optional(),
  motivation: z.string().trim().max(1000).optional(),
  secrets: z.string().trim().max(1000).optional(),
  bio: z.string().trim().max(500).optional(),
  country: z.string().trim().max(60).optional(),
  city: z.string().trim().max(100).optional(),
  conversationStyle: conversationStyleSchema,
  likes: z.array(categoryDetailItemSchema).default([]),
  dislikes: z.array(categoryDetailItemSchema).default([]),
  lifestyle: lifestyleSchema,
  appearance: appearanceSchema,
  mutableTraits: z.array(z.string()).default([]),
  immutableTraits: z.array(z.string()).default([]),
  lifeGoals: z.array(z.string()).default([]),
  fears: z.array(z.string()).default([]),
  insecurities: z.array(z.string()).default([]),
  appGoals: z.array(z.string()).default([]),
  boundaryTopics: z.array(z.string()).default([]),
  discomfortTriggers: z.array(z.string()).default([]),
  knowledgeTopics: z.array(knowledgeTopicSchema).default([]),
  definingEvents: z.array(definingEventSchema).default([]),
  socialCircle: z.array(socialCircleEntrySchema).default([]),
});
export type NpcSuggestRequestInput = z.infer<typeof npcSuggestRequestSchema>;

export const suggestionTargetSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  gender: z.enum(["MALE", "FEMALE", "TRANS", "OTHER"]).optional(),
  birthdate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
    .optional(),
  bio: z.string().trim().max(500).optional(),
  country: z.string().trim().max(60).optional(),
  city: z.string().trim().max(100).optional(),
  archetype: z.string().trim().max(60).optional(),
  personality: z.string().trim().max(1000).optional(),
  backstory: z.string().trim().max(2000).optional(),
  motivation: z.string().trim().max(1000).optional(),
  secrets: z.string().trim().max(1000).optional(),
  conversationStyle: conversationStyleSchema.optional(),
  likes: z.array(categoryDetailItemSchema).optional(),
  dislikes: z.array(categoryDetailItemSchema).optional(),
  lifestyle: lifestyleSchema.optional(),
  appearance: appearanceSchema.optional(),
  mutableTraits: boundedStringArray(150).optional(),
  immutableTraits: boundedStringArray(150).optional(),
  lifeGoals: boundedStringArray(200).optional(),
  fears: boundedStringArray(150).optional(),
  insecurities: boundedStringArray(150).optional(),
  appGoals: boundedStringArray(150).optional(),
  boundaryTopics: boundedStringArray(150).optional(),
  discomfortTriggers: boundedStringArray(150).optional(),
  knowledgeTopics: z.array(knowledgeTopicSchema).optional(),
  definingEvents: z.array(definingEventSchema).optional(),
  socialCircle: z.array(socialCircleEntrySchema).optional(),
});

export const npcSuggestResponseSchema = z.object({
  suggestions: suggestionTargetSchema,
  inconsistencies: z.array(z.string()).default([]),
});

// "Sugerir con IA" reducido para bots decorativos — solo identidad + bio (5
// campos), sin las ~22 claves narrativas de un personaje maestro. Request
// laxo por la misma razón que npcSuggestRequestSchema: el borrador puede
// venir a medio llenar o vacío.
export const decorativeBotSuggestRequestSchema = z.object({
  freeformNotes: z.string().trim().max(1000).optional(),
  name: z.string().trim().max(60).optional(),
  gender: z.enum(["MALE", "FEMALE", "TRANS", "OTHER"]).optional(),
  country: z.string().trim().max(60).optional(),
  city: z.string().trim().max(100).optional(),
  bio: z.string().trim().max(500).optional(),
});
export type DecorativeBotSuggestRequestInput = z.infer<typeof decorativeBotSuggestRequestSchema>;

export const decorativeBotSuggestionSchema = z.object({
  name: z.string().trim().min(1).max(60),
  gender: z.enum(["MALE", "FEMALE", "TRANS", "OTHER"]),
  // La IA calcula esto en base a una edad, pero suggestDecorativeBotProfile
  // (bedrock.ts) siempre lo fuerza al rango antes de llegar acá con un clamp
  // — este refine es la red de seguridad, no el mecanismo principal.
  birthdate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
    .refine((value) => isWithinAgeRange(new Date(value), DECORATIVE_BOT_MIN_AGE, DECORATIVE_BOT_MAX_AGE), {
      message: `Debe tener entre ${DECORATIVE_BOT_MIN_AGE} y ${DECORATIVE_BOT_MAX_AGE} años`,
    }),
  country: z.string().refine(isValidCountryName, { message: "País no reconocido" }),
  city: z.string().trim().min(1).max(100),
  bio: z.string().trim().min(1).max(500),
});
export type DecorativeBotSuggestion = z.infer<typeof decorativeBotSuggestionSchema>;

export const decorativeBotSuggestResponseSchema = z.object({
  suggestion: decorativeBotSuggestionSchema.partial(),
});
export type NpcSuggestResult = z.infer<typeof npcSuggestResponseSchema>;
