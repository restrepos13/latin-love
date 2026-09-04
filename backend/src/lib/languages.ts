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
  { code: "fa", name: "فارسی" },
  { code: "ur", name: "اردو" },
  { code: "bn", name: "বাংলা" },
  { code: "tr", name: "Türkçe" },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "he", name: "עברית" },
  { code: "ps", name: "پښتو" },
  { code: "ta", name: "தமிழ்" },
  { code: "th", name: "ไทย" },
  { code: "vi", name: "Tiếng Việt" },
  // ISO 639-3 (no hay código 639-1 propio) — Sorani específicamente, no
  // kurdo en general: escritura árabe, RTL. Distinto de Kurmanji (script
  // latino, LTR), que no está en esta lista.
  { code: "ckb", name: "کوردیی ناوەندی" },
  // ISO 639-3 — variante afgana del persa, deliberadamente separada de "fa"
  // (Farsi/Irán): a pedido explícito, no un dialecto fusionado.
  { code: "prs", name: "دری" },
  { code: "pa", name: "ਪੰਜਾਬੀ" },
  { code: "ru", name: "Русский" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "te", name: "తెలుగు" },
  // ISO 639-3 — árabe egipcio, separado de "ar" a pedido explícito, mismo
  // criterio que ckb/prs.
  { code: "arz", name: "مصرى" },
];

const LANGUAGE_CODES = new Set(LANGUAGES.map((l) => l.code));

export function isValidLanguageCode(code: string): boolean {
  return LANGUAGE_CODES.has(code);
}
