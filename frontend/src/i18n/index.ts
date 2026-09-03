import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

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

import enCommon from './locales/en/common.json'
import enLanding from './locales/en/landing.json'
import enAuth from './locales/en/auth.json'
import enLegal from './locales/en/legal.json'
import enOnboarding from './locales/en/onboarding.json'
import enDiscover from './locales/en/discover.json'
import enExplore from './locales/en/explore.json'
import enLikes from './locales/en/likes.json'
import enMatches from './locales/en/matches.json'
import enProfile from './locales/en/profile.json'
import enNotifications from './locales/en/notifications.json'
import enCommunity from './locales/en/community.json'
import enSettingsHub from './locales/en/settingsHub.json'

import frCommon from './locales/fr/common.json'
import frLanding from './locales/fr/landing.json'
import frAuth from './locales/fr/auth.json'
import frLegal from './locales/fr/legal.json'
import frOnboarding from './locales/fr/onboarding.json'
import frDiscover from './locales/fr/discover.json'
import frExplore from './locales/fr/explore.json'
import frLikes from './locales/fr/likes.json'
import frMatches from './locales/fr/matches.json'
import frProfile from './locales/fr/profile.json'
import frNotifications from './locales/fr/notifications.json'
import frCommunity from './locales/fr/community.json'
import frSettingsHub from './locales/fr/settingsHub.json'

export const SUPPORTED_LANGUAGES = ['es', 'en', 'fr'] as const
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]

// Namespace por página/grupo de páginas en vez de un solo diccionario gigante
// — así cada página solo carga (y cada quien que la traduce solo toca) su
// propio archivo, sin pisarse entre sí. Un poco de duplicación de palabras
// sueltas ("Cancelar", "Guardar") entre namespaces es aceptable a este
// tamaño; no vale la pena la complejidad de deduplicarlas.
const resources = {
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
  en: {
    common: enCommon,
    landing: enLanding,
    auth: enAuth,
    legal: enLegal,
    onboarding: enOnboarding,
    discover: enDiscover,
    explore: enExplore,
    likes: enLikes,
    matches: enMatches,
    profile: enProfile,
    notifications: enNotifications,
    community: enCommunity,
    settingsHub: enSettingsHub,
  },
  fr: {
    common: frCommon,
    landing: frLanding,
    auth: frAuth,
    legal: frLegal,
    onboarding: frOnboarding,
    discover: frDiscover,
    explore: frExplore,
    likes: frLikes,
    matches: frMatches,
    profile: frProfile,
    notifications: frNotifications,
    community: frCommunity,
    settingsHub: frSettingsHub,
  },
}

void i18n
  // Solo mira localStorage, nunca el idioma del navegador/SO — el mercado
  // principal es LatAm y no queremos que a alguien con el celular en inglés
  // (muy común aunque hable español) le aparezca la app en inglés sin haberlo
  // pedido. Default real es español (fallbackLng) hasta que la persona elija
  // explícitamente otra cosa con el botón.
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'es',
    supportedLngs: SUPPORTED_LANGUAGES as unknown as string[],
    defaultNS: 'common',
    detection: {
      order: ['localStorage'],
      caches: ['localStorage'],
      lookupLocalStorage: 'latinlove-language',
    },
    interpolation: { escapeValue: false },
    returnEmptyString: false,
  })

export default i18n
