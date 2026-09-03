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
]
