// Subconjunto de SupportedLanguage (src/i18n/index.ts) usado como valor en
// esta tabla — deliberadamente NO importado de ahí: ese módulo trae consigo
// i18next/DOM/JSON en tiempo de análisis de tipos, y este archivo también lo
// importa middleware.ts (edge runtime, sin DOM, con su propio tsconfig). Si
// alguna vez se agrega un país mapeado a un idioma nuevo, agregarlo acá
// también.
type GeoLanguage = 'es' | 'en' | 'fr' | 'ru' | 'ja' | 'ko' | 'hi' | 'ur' | 'bn' | 'arz' | 'ar' | 'fa' | 'prs' | 'tr' | 'id' | 'he' | 'th' | 'vi'

// Mapeo país (ISO 3166-1 alpha-2, tal cual lo entrega la geolocalización de
// Vercel) → idioma por defecto. Deliberadamente conservador: solo mapea un
// país cuando tiene una mayoría clara de un idioma que la app ya traduce —
// India, Afganistán y el mundo árabe fuera de Egipto son multilingües y no
// tienen un match limpio de "un país = un idioma", así que se resuelven con
// el idioma administrativo/mayoritario más común (hindi, dari, árabe
// estándar) en vez de intentar adivinar por región. Tamil, Telugu, Panyabí y
// kurdo (sorani) no tienen un país propio con mayoría clara de ese idioma,
// así que quedan accesibles solo desde el selector manual, nunca por geo.
const COUNTRY_TO_LANGUAGE: Record<string, GeoLanguage> = {
  // Español — el mercado principal de la app, mismo idioma que ya era el
  // default antes de esto. Incluye Guinea Ecuatorial (único país
  // hispanohablante fuera de América/España).
  AR: 'es',
  BO: 'es',
  CL: 'es',
  CO: 'es',
  CR: 'es',
  CU: 'es',
  DO: 'es',
  EC: 'es',
  SV: 'es',
  GQ: 'es',
  GT: 'es',
  HN: 'es',
  MX: 'es',
  NI: 'es',
  PA: 'es',
  PY: 'es',
  PE: 'es',
  PR: 'es',
  ES: 'es',
  UY: 'es',
  VE: 'es',

  US: 'en',
  GB: 'en',
  CA: 'en',
  AU: 'en',
  NZ: 'en',
  IE: 'en',

  FR: 'fr',
  RU: 'ru',
  BY: 'ru',
  JP: 'ja',
  KR: 'ko',
  IN: 'hi',
  PK: 'ur',
  BD: 'bn',
  EG: 'arz',

  // Árabe estándar — el resto del mundo árabe (Egipto ya tiene su propia
  // variante coloquial arriba).
  SA: 'ar',
  AE: 'ar',
  QA: 'ar',
  KW: 'ar',
  OM: 'ar',
  BH: 'ar',
  JO: 'ar',
  LB: 'ar',
  SY: 'ar',
  IQ: 'ar',
  YE: 'ar',
  MA: 'ar',
  DZ: 'ar',
  TN: 'ar',
  LY: 'ar',
  SD: 'ar',

  IR: 'fa',
  AF: 'prs',
  TR: 'tr',
  ID: 'id',
  IL: 'he',
  TH: 'th',
  VN: 'vi',
}

// Comodín explícito, a pedido: cualquier país detectado que no esté en la
// tabla de arriba (Alemania, Brasil, Nigeria, etc.) cae acá — inglés, no
// español, porque para esos países el español tampoco es una adivinanza
// mejor que el inglés. Si no se detectó país en absoluto (geolocalización
// no disponible), no se usa este comodín — ver middleware.ts, que en ese
// caso no pone cookie y deja el fallback de siempre (es) intacto.
const UNMATCHED_COUNTRY_FALLBACK: GeoLanguage = 'en'

export function languageForCountry(country: string | undefined | null): GeoLanguage | null {
  if (!country) return null
  return COUNTRY_TO_LANGUAGE[country.toUpperCase()] ?? UNMATCHED_COUNTRY_FALLBACK
}
