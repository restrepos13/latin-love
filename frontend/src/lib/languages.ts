export interface Language {
  code: string
  name: string
  spanishName: string
  flag: string
}

// Debe coincidir exactamente con backend/src/lib/languages.ts — esa copia es
// la que valida en el servidor que el idioma enviado sea uno real.
// `name` es el nombre en el propio idioma (para el selector, donde cada quien
// debe reconocer el suyo, sin importar el idioma de la UI). `spanishName` es
// el nombre en español — histórico de cuando toda la UI estaba fija en
// español, ahora solo sirve como valor por defecto/fallback; para mostrar el
// nombre de un idioma en tarjetas/resúmenes de perfil, los call sites deben
// traducirlo al idioma actual de la UI con t(`common:languageNames.${code}`)
// en vez de leer `spanishName` directamente.
// `flag` es la bandera del país de origen del idioma (convención de la mayoría
// de selectores de idioma) — no representa a todos los países donde se habla.
export const LANGUAGES: Language[] = [
  { code: 'es', name: 'Español', spanishName: 'Español', flag: '🇪🇸' },
  { code: 'en', name: 'English', spanishName: 'Inglés', flag: '🇬🇧' },
  { code: 'pt', name: 'Português', spanishName: 'Portugués', flag: '🇵🇹' },
  { code: 'ar', name: 'عربي', spanishName: 'Árabe', flag: '🇸🇦' },
  { code: 'fr', name: 'Français', spanishName: 'Francés', flag: '🇫🇷' },
  { code: 'hi', name: 'हिन्दी', spanishName: 'Hindi', flag: '🇮🇳' },
  { code: 'fa', name: 'فارسی', spanishName: 'Persa (Farsi)', flag: '🇮🇷' },
  { code: 'ur', name: 'اردو', spanishName: 'Urdu', flag: '🇵🇰' },
  { code: 'bn', name: 'বাংলা', spanishName: 'Bengalí', flag: '🇧🇩' },
  { code: 'tr', name: 'Türkçe', spanishName: 'Turco', flag: '🇹🇷' },
  { code: 'id', name: 'Bahasa Indonesia', spanishName: 'Indonesio', flag: '🇮🇩' },
  { code: 'he', name: 'עברית', spanishName: 'Hebreo', flag: '🇮🇱' },
  { code: 'ps', name: 'پښتو', spanishName: 'Pastún', flag: '🇦🇫' },
  { code: 'ta', name: 'தமிழ்', spanishName: 'Tamil', flag: '🇮🇳' },
  { code: 'th', name: 'ไทย', spanishName: 'Tailandés', flag: '🇹🇭' },
  { code: 'vi', name: 'Tiếng Việt', spanishName: 'Vietnamita', flag: '🇻🇳' },
  // ISO 639-3 (sin código 639-1 propio) — Sorani específicamente, no kurdo en
  // general: escritura árabe, RTL. Kurmanji (script latino, LTR) no está acá.
  { code: 'ckb', name: 'کوردیی ناوەندی', spanishName: 'Kurdo (Sorani)', flag: '🇮🇶' },
  // ISO 639-3 — variante afgana del persa, deliberadamente separada de "fa"
  // (Farsi/Irán) a pedido explícito, no un dialecto fusionado.
  { code: 'prs', name: 'دری', spanishName: 'Dari', flag: '🇦🇫' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', spanishName: 'Panyabí', flag: '🇮🇳' },
  { code: 'ru', name: 'Русский', spanishName: 'Ruso', flag: '🇷🇺' },
  { code: 'ja', name: '日本語', spanishName: 'Japonés', flag: '🇯🇵' },
  { code: 'ko', name: '한국어', spanishName: 'Coreano', flag: '🇰🇷' },
  { code: 'te', name: 'తెలుగు', spanishName: 'Telugu', flag: '🇮🇳' },
  // ISO 639-3 — árabe egipcio, deliberadamente separado de "ar" (árabe
  // estándar) a pedido explícito: vocabulario/tono cotidiano distinto,
  // mismo criterio que ckb/prs con sus idiomas "madre".
  { code: 'arz', name: 'مصرى', spanishName: 'Árabe egipcio', flag: '🇪🇬' },
]
