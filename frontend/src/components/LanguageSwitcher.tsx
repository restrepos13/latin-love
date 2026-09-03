import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n'

const LANGUAGE_LABEL: Record<SupportedLanguage, string> = { es: 'ES', en: 'EN', fr: 'FR' }

// Un solo componente reusado en toda la app (páginas públicas y el shell
// autenticado) — cambia el idioma global de i18next, que ya se encarga de
// guardarlo en localStorage (ver i18n/index.ts) para la próxima visita.
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { i18n } = useTranslation()
  const current = (i18n.resolvedLanguage ?? 'es') as SupportedLanguage

  return (
    <div className={`inline-flex gap-1 rounded-full bg-white/70 p-1 ${className}`} role="group" aria-label="Idioma">
      {SUPPORTED_LANGUAGES.map((lang) => (
        <button
          key={lang}
          type="button"
          onClick={() => void i18n.changeLanguage(lang)}
          aria-pressed={current === lang}
          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
            current === lang ? 'bg-brand-600 text-white' : 'text-gray-500 hover:bg-white'
          }`}
        >
          {LANGUAGE_LABEL[lang]}
        </button>
      ))}
    </div>
  )
}
