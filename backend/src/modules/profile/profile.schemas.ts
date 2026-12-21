import { z } from "zod";
import { isValidCountryName } from "../../lib/countries";
import { isValidLanguageCode } from "../../lib/languages";

const MIN_AGE = 18;

const languageCodeSchema = z.string().refine(isValidLanguageCode, { message: "Idioma no reconocido" });

export function isAtLeastMinAge(birthdate: Date, now: Date = new Date()): boolean {
  const minBirthdate = new Date(now.getFullYear() - MIN_AGE, now.getMonth(), now.getDate());
  return birthdate <= minBirthdate;
}

export const upsertProfileSchema = z
  .object({
    name: z.string().min(1),
    birthdate: z.coerce.date().refine(isAtLeastMinAge, { message: "Debes tener al menos 18 años" }),
    gender: z.enum(["MALE", "FEMALE", "TRANS", "OTHER"]),
    // Distinta de gender a propósito (quién soy vs. a quién me atrae) — ver
    // el comentario del enum Orientation en schema.prisma. Nullable porque
    // nadie debe quedar obligado a declararla.
    orientation: z.enum(["HETEROSEXUAL", "HOMOSEXUAL", "BISEXUAL", "OTHER"]).nullable().optional(),
    bio: z.string().optional(),
    country: z.string().refine(isValidCountryName, { message: "País no reconocido" }).optional(),
    city: z.string().min(1).max(100).optional(),
    lat: z.number().optional(),
    lng: z.number().optional(),
    preferredGenders: z.array(z.enum(["MALE", "FEMALE", "TRANS", "OTHER"])).default([]),
    minAge: z.number().int().min(18).max(99).default(18),
    maxAge: z.number().int().min(18).max(99).default(99),
    // 20000 cubre cualquier distancia real en la Tierra (el punto antípoda
    // más lejano son ~20015km) — sin este tope, un número absurdo (typo o
    // pegado por error) no cabe en la columna INT4 y tumba el upsert entero.
    maxDistanceKm: z.number().int().min(1).max(20_000).default(50),
    interestIds: z.array(z.string()).max(15).default([]),
    customTags: z
      .array(z.string().trim().min(1).max(30))
      .max(10)
      .default([]),
    intentions: z
      .array(z.enum(["RELATIONSHIP", "CASUAL", "INTERCULTURAL", "NEW_EXPERIENCES"]))
      .default([]),
    primaryLanguage: languageCodeSchema.optional(),
    otherLanguages: z.array(languageCodeSchema).default([]),
    requireVerifiedMatches: z.boolean().default(false),
  })
  // Sin esto, minAge > maxAge arma un rango de fechas imposible en
  // discovery/eligibility.ts (birthdate posterior a X y anterior a un X más
  // viejo) y Descubrir se queda mostrando "No hay más perfiles" para
  // siempre, sin que nada le diga a la persona que el problema es su propio
  // filtro de edad.
  .refine((data) => data.minAge <= data.maxAge, {
    message: "La edad mínima no puede ser mayor que la máxima",
    path: ["minAge"],
  });

export type UpsertProfileInput = z.infer<typeof upsertProfileSchema>;

// Endpoints dedicados de "Idiomas y traducción" y "Privacidad y viajes".
// Separados de upsertProfileSchema a propósito: ese schema tiene defaults en
// casi todos sus campos y PUT /profile/me los esparce enteros, así que meter
// estos ajustes ahí haría que guardar el perfil desde otra pantalla los
// reseteara sin que el usuario lo pidiera.
// primaryLanguage es nullable, no solo optional: `undefined` en un update de
// Prisma significa "no toques este campo", así que sin el null explícito la
// opción "Sin especificar" del selector no podría borrar un idioma ya puesto.
export const translationSettingsSchema = z.object({
  autoTranslate: z.boolean(),
  showOriginalAlways: z.boolean().optional(),
  primaryLanguage: languageCodeSchema.nullable().optional(),
  otherLanguages: z.array(languageCodeSchema).max(10).optional(),
});

export const privacySettingsSchema = z.object({
  discoverable: z.boolean(),
});

// Modo viaje. lat/lng vienen del catálogo de ciudades (GET /locations/cities),
// no de texto libre, para que la distancia calculada sea real.
export const travelSettingsSchema = z.object({
  city: z.string().trim().min(1).max(100),
  country: z.string().trim().min(1).max(100),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const extractInterestsSchema = z.object({
  bio: z.string().min(1).max(2000),
});

export type ExtractInterestsInput = z.infer<typeof extractInterestsSchema>;

// Quiz "Afinidad de Cupido" — 4 preguntas de opción fija. Los valores son
// códigos cortos en español (no las frases completas del mockup), validados
// acá como literales fijos en vez de un enum de Postgres por campo: más
// fácil de ajustar si cambian las opciones del quiz más adelante, sin
// migración. Mapeo opción del mockup -> código:
// seekingType:  "Una relación seria" -> seria | "Conocer y ver qué pasa" -> casual | "Nuevas amistades" -> amistad
// idealWeekend: "Aventura y naturaleza" -> aventura | "Cena y conversación" -> cena | "Casa, película y descanso" -> casa
// partnerValue: "Lealtad" -> lealtad | "Sentido del humor" -> humor | "Ambición" -> ambicion
// wantsKids:    "Sí" -> si | "No" -> no | "Quizás" -> quizas
export const cupidoAffinityInputSchema = z.object({
  seekingType: z.enum(["seria", "casual", "amistad"]),
  idealWeekend: z.enum(["aventura", "cena", "casa"]),
  partnerValue: z.enum(["lealtad", "humor", "ambicion"]),
  wantsKids: z.enum(["si", "no", "quizas"]),
});

export type CupidoAffinityInput = z.infer<typeof cupidoAffinityInputSchema>;
