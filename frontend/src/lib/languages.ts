export interface Language {
  code: string
  name: string
  spanishName: string
}

// Debe coincidir exactamente con backend/src/lib/languages.ts — esa copia es
// la que valida en el servidor que el idioma enviado sea uno real.
// `name` es el nombre en el propio idioma (para el selector, donde cada quien
// debe reconocer el suyo); `spanishName` es la traducción al español (para
// mostrarlo en tarjetas/resúmenes de perfil, que siempre están en español).
export const LANGUAGES: Language[] = [
  { code: 'es', name: 'Español', spanishName: 'Español' },
  { code: 'en', name: 'English', spanishName: 'Inglés' },
  { code: 'pt', name: 'Português', spanishName: 'Portugués' },
  { code: 'ar', name: 'عربي', spanishName: 'Árabe' },
]
