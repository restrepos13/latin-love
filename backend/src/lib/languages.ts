export interface Language {
  code: string;
  name: string;
}

// ISO 639-1. Lista curada (no todos los idiomas del mundo, a diferencia de
// countries.ts) — son los idiomas que la app ofrece para el paso de onboarding
// "¿Qué idiomas hablas?". Se duplica en frontend/src/lib/languages.ts; esta
// copia es la que valida en el servidor que el idioma enviado sea uno real.
export const LANGUAGES: Language[] = [
  { code: "es", name: "Español" },
  { code: "en", name: "English" },
  { code: "pt", name: "Português" },
  { code: "ar", name: "عربي" },
  { code: "fr", name: "Français" },
  { code: "hi", name: "हिन्दी" },
];

const LANGUAGE_CODES = new Set(LANGUAGES.map((l) => l.code));

export function isValidLanguageCode(code: string): boolean {
  return LANGUAGE_CODES.has(code);
}
