import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import resourcesToBackend from 'i18next-resources-to-backend'

// Español precargado de forma estática (no perezosa) — es fallbackLng Y el
// idioma por defecto real de la app (mercado LatAm), así que la enorme
// mayoría de las cargas de página nunca deberían depender de una traducción
// que todavía no llegó. Todos los demás idiomas (17, incluidos inglés y
// francés) se cargan bajo demanda vía resourcesToBackend más abajo — antes
// los 18 idiomas se importaban estáticamente acá mismo (234 archivos),
// inflando el bundle inicial en ~1MB sin que casi nadie use más que uno o
// dos de esos idiomas en la práctica.
import esCommon from './locales/es/common.json'
import esLanding from './locales/es/landing.json'
import esAuth from './locales/es/auth.json'
import esLegal from './locales/es/legal.json'
import esOnboarding from './locales/es/onboarding.json'
import esDiscover from './locales/es/discover.json'
import esExplore from './locales/es/explore.json'
import esLikes from './locales/es/likes.json'
import esMatches from './locales/es/matches.json'
import esProfile from './locales/es/profile.json'
import esNotifications from './locales/es/notifications.json'
import esCommunity from './locales/es/community.json'
import esSettingsHub from './locales/es/settingsHub.json'

export const SUPPORTED_LANGUAGES = ['es', 'en', 'fr', 'ar', 'hi', 'fa', 'ur', 'bn', 'tr', 'id', 'he', 'ps', 'ta', 'th', 'vi', 'ckb', 'prs', 'pa', 'ru', 'ja', 'ko', 'te', 'arz'] as const
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]

// Idiomas que se leen de derecha a izquierda — controla el atributo dir del
// documento (ver el listener languageChanged más abajo), no la traducción en
// sí. Sorani (ckb), Dari (prs) y árabe egipcio (arz) usan escritura
// árabe/persa, por eso van acá aunque no tengan código ISO 639-1 propio.
export const RTL_LANGUAGES: readonly SupportedLanguage[] = ['ar', 'fa', 'ur', 'he', 'ps', 'ckb', 'prs', 'arz']

export const NAMESPACES = ['common', 'landing', 'auth', 'legal', 'onboarding', 'discover', 'explore', 'likes', 'matches', 'profile', 'notifications', 'community', 'settingsHub'] as const

void i18n
  // Nunca mira el idioma del navegador/SO — el mercado principal es LatAm y
  // no queremos que a alguien con el celular en inglés (muy común aunque
  // hable español) le aparezca la app en inglés sin haberlo pedido.
  //
  // localStorage manda siempre que exista (una elección explícita, del
  // selector o ya detectada antes, nunca se pisa). Sin eso, mira la cookie
  // `latinlove-geo-lang` que deja puesta middleware.ts (ver ese archivo) con
  // una sugerencia según el país real de quien visita — se cachea de
  // inmediato en localStorage (ver `caches` abajo), así que esa sugerencia
  // corre una sola vez, en la primera visita. Sin cookie ni localStorage
  // (geolocalización no disponible, ej. en local), cae a español
  // (fallbackLng), el default de siempre.
  .use(LanguageDetector)
  // Backend perezoso: se llama solo para namespaces/idiomas que todavía no
  // están en `resources` de abajo — español nunca pasa por acá porque ya
  // llega precargado, así que este import() dinámico jamás bloquea la carga
  // inicial de la página en el caso común.
  .use(
    resourcesToBackend(
      (language: string, namespace: string) => import(`./locales/${language}/${namespace}.json`)
    )
  )
  .use(initReactI18next)
  .init({
    resources: {
      es: {
        common: esCommon,
        landing: esLanding,
        auth: esAuth,
        legal: esLegal,
        onboarding: esOnboarding,
        discover: esDiscover,
        explore: esExplore,
        likes: esLikes,
        matches: esMatches,
        profile: esProfile,
        notifications: esNotifications,
        community: esCommunity,
        settingsHub: esSettingsHub,
      },
    },
    fallbackLng: 'es',
    supportedLngs: SUPPORTED_LANGUAGES as unknown as string[],
    ns: NAMESPACES as unknown as string[],
    defaultNS: 'common',
    partialBundledLanguages: true,
    detection: {
      order: ['localStorage', 'cookie'],
      caches: ['localStorage'],
      lookupLocalStorage: 'latinlove-language',
      lookupCookie: 'latinlove-geo-lang',
    },
    interpolation: { escapeValue: false },
    returnEmptyString: false,
    // Sin esto, useTranslation "suspende" el componente hasta que el
    // namespace/idioma pedido termine de cargar — la app no envuelve nada en
    // <Suspense> hoy, así que eso rompería la primera vez que alguien entra
    // con un idioma distinto de español guardado. Con esto en false,
    // react-i18next re-renderiza solo cuando el recurso perezoso llega
    // (normalmente un solo tick, imperceptible) en vez de tirar una promesa.
    react: { useSuspense: false },
  })

// dir="rtl"/lang en <html> según el idioma activo — sin esto, árabe/persa/
// urdu/hebreo/pastún/sorani/dari se leerían de izquierda a derecha, que es
// simplemente incorrecto para esos idiomas (no es una preferencia visual).
function applyDocumentDirection(lang: string): void {
  const isRtl = (RTL_LANGUAGES as readonly string[]).includes(lang)
  document.documentElement.dir = isRtl ? 'rtl' : 'ltr'
  document.documentElement.lang = lang
}

applyDocumentDirection(i18n.language)
i18n.on('languageChanged', applyDocumentDirection)

export default i18n
