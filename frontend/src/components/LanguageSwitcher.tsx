import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n'
import { LANGUAGES } from '../lib/languages'

// Nombre a mostrar en el propio selector — SIEMPRE el nombre nativo (para que
// cada quien reconozca el suyo, sin importar el idioma de la UI todavía
// activo), nunca traducido. `lib/languages.ts` no tiene entrada para "en"
// como tal en su propio idioma dentro de sí mismo — se arma acá porque
// LanguageSwitcher es el único lugar que necesita ES/EN/FR con su bandera.
const FALLBACK_NAME: Partial<Record<SupportedLanguage, { name: string; flag: string }>> = {
  es: { name: 'Español', flag: '🇪🇸' },
  en: { name: 'English', flag: '🇬🇧' },
  fr: { name: 'Français', flag: '🇫🇷' },
}

function labelFor(lang: SupportedLanguage): string {
  const fromCatalog = LANGUAGES.find((l) => l.code === lang)
  const fallback = FALLBACK_NAME[lang]
  const flag = fromCatalog?.flag ?? fallback?.flag ?? '🌐'
  const name = fromCatalog?.name ?? fallback?.name ?? lang.toUpperCase()
  return `${flag} ${name}`
}

// Un solo componente reusado en toda la app (páginas públicas y el shell
// autenticado) — cambia el idioma global de i18next, que ya se encarga de
// guardarlo en localStorage y de actualizar dir="rtl"/"ltr" en <html> (ver
// i18n/index.ts) para la próxima visita.
//
// <select> nativo a propósito, no una lista custom: con 18 idiomas (varios en
// scripts no latinos) un listbox hecho a mano tendría que reinventar
// teclado/lector de pantalla/orden RTL — el <select> del navegador ya lo hace
// bien en los tres, y el contenedor de afuera mantiene el look de píldora que
// ya tenía este componente.
export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { i18n } = useTranslation()
  const current = (i18n.resolvedLanguage ?? 'es') as SupportedLanguage

  return (
    <div className={`inline-flex items-center rounded-full bg-white/70 px-1 ${className}`}>
      <select
        value={current}
        onChange={(event) => void i18n.changeLanguage(event.target.value)}
        aria-label="Idioma"
        // dir="ltr" fijo en el <select> mismo (independiente del documento):
        // el orden bandera+nombre de cada opción se lee igual de natural sin
        // importar el idioma activo, y evita que el navegador alinee el
        // texto de la lista desplegable al revés solo porque el documento
        // ya está en RTL.
        dir="ltr"
        className="rounded-full bg-transparent px-2.5 py-1 text-xs font-semibold text-gray-600 focus:outline-none"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang} value={lang}>
            {labelFor(lang)}
          </option>
        ))}
      </select>
    </div>
  )
}
