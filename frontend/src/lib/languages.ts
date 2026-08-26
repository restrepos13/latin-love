export interface Language {
  code: string
  name: string
}

// Debe coincidir exactamente con backend/src/lib/languages.ts — esa copia es
// la que valida en el servidor que el idioma enviado sea uno real.
export const LANGUAGES: Language[] = [
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
  { code: 'pt', name: 'Português' },
  { code: 'ar', name: 'عربي' },
]
