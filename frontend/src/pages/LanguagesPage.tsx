import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useTranslation } from 'react-i18next'
import { AppShell } from '../components/AppShell'
import { PhotoPlaceholder } from '../components/PhotoPlaceholder'
import { api } from '../lib/api'
import { LANGUAGES } from '../lib/languages'
import { LANGUAGE_CATALOG } from '../lib/languageCatalog'
import { useToastStore } from '../stores/toastStore'
import type { Profile } from '../types'

// Los códigos que la traducción sabe manejar de verdad (backend/src/lib/languages.ts).
// El catálogo grande de abajo es solo de vitrina: enseña a dónde va la
// experiencia, pero elegir uno de esos no puede guardar nada, porque el
// backend rechazaría el código y —peor— la traducción no sabría traducir ahí.
const SUPPORTED_CODES = new Set(LANGUAGES.map((language) => language.code))

// Conversación de ejemplo. Va en un idioma REALMENTE soportado a propósito:
// ilustrarla con uno que aparece como "Próximamente" en la lista de abajo
// sería prometer algo que la app no hace todavía.
// El nombre de la persona y los mensajes de ejemplo (árabe/español) no son
// contenido dinámico de IA — son texto de demostración fijo, así que sí se
// traducen como cualquier otra copia estática de la interfaz.
const DEMO = {
  speaker: 'languages.demo.speaker',
  speaksLabel: 'languages.demo.speaksLabel',
  sent: 'languages.demo.sent',
  sentCaption: 'languages.demo.sentCaption',
  received: 'languages.demo.received',
  receivedCaption: 'languages.demo.receivedCaption',
}

function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50 ${
        checked ? 'bg-emerald-400' : 'bg-gray-200'
      }`}
    >
      <span
        className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
          checked ? 'left-6' : 'left-1'
        }`}
      />
    </button>
  )
}

function SettingCard({
  badge,
  badgeClass,
  title,
  subtitle,
  control,
}: {
  badge: string
  badgeClass: string
  title: string
  subtitle: string
  control: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white ${badgeClass}`}
        >
          {badge}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-gray-900">{title}</p>
          <p className="truncate text-xs text-gray-500">{subtitle}</p>
        </div>
      </div>
      {control}
    </div>
  )
}

export function LanguagesPage() {
  const { t } = useTranslation('settingsHub')
  const pushToast = useToastStore((state) => state.push)

  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [primaryLanguage, setPrimaryLanguage] = useState<string | null>(null)
  const [autoTranslate, setAutoTranslate] = useState(true)
  const [showOriginalAlways, setShowOriginalAlways] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  function load() {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<Profile | null>('/profile/me')
      .then((res) => {
        if (res.data) {
          setPrimaryLanguage(res.data.primaryLanguage)
          setAutoTranslate(res.data.autoTranslate)
          setShowOriginalAlways(res.data.showOriginalAlways)
        }
      })
      .catch(() => {
        // Sin este catch, un fallo acá dejaba los toggles en sus valores por
        // defecto sin avisar — guardar desde ahí sobreescribiría las
        // preferencias reales con esos defaults. Con el error visible, se
        // deshabilitan los controles hasta reintentar (ver JSX de abajo).
        setLoadError(true)
      })
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  // El schema del backend exige autoTranslate siempre, así que cada guardado
  // manda el estado completo y no solo el campo que cambió.
  async function save(next: {
    primaryLanguage?: string | null
    autoTranslate?: boolean
    showOriginalAlways?: boolean
  }) {
    const payload = {
      autoTranslate: next.autoTranslate ?? autoTranslate,
      showOriginalAlways: next.showOriginalAlways ?? showOriginalAlways,
      primaryLanguage: next.primaryLanguage !== undefined ? next.primaryLanguage : primaryLanguage,
    }

    setIsSaving(true)
    try {
      await api.patch('/profile/me/translation', payload)
      setAutoTranslate(payload.autoTranslate)
      setShowOriginalAlways(payload.showOriginalAlways)
      setPrimaryLanguage(payload.primaryLanguage)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: t('languages.toasts.saveFailed.title'), body: message ?? t('languages.toasts.saveFailed.body') })
    } finally {
      setIsSaving(false)
    }
  }

  function selectLanguage(code: string, nativeName: string) {
    if (!SUPPORTED_CODES.has(code)) {
      pushToast({
        title: t('languages.toasts.comingSoon.title'),
        body: t('languages.toasts.comingSoon.body', { language: nativeName }),
      })
      return
    }
    void save({ primaryLanguage: code })
  }

  const activeCount = LANGUAGE_CATALOG.filter((language) => SUPPORTED_CODES.has(language.code)).length

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl p-6">
        <div className="flex items-center gap-3">
          <Link
            to="/advanced-features"
            aria-label={t('languages.back')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            <span className="inline-block rtl:rotate-180">←</span>
          </Link>
          <h1 className="text-3xl font-extrabold text-gray-900">{t('languages.title')}</h1>
        </div>

        <section className="relative mt-5 overflow-hidden rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 px-7 py-7">
          <div className="relative z-10 max-w-2xl">
            <p className="text-xs font-bold tracking-widest text-brand-200 uppercase">
              {t('languages.hero.eyebrow')}
            </p>
            <h2 className="mt-2 text-3xl leading-tight font-extrabold text-white">
              {t('languages.hero.titleLine1')}
              <br />
              <span className="italic">{t('languages.hero.titleLine2')}</span>
            </h2>
            <p className="mt-3 text-sm text-white/80">{t('languages.hero.description')}</p>
          </div>
          {/* Degradado decorativo donde el diseño lleva una foto — se cambia por
              un <img> cuando exista el asset. aria-hidden porque no aporta nada
              a quien usa lector de pantalla. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 bg-gradient-to-l from-brand-500/40 to-transparent md:block"
          />
        </section>

        <h2 className="mt-7 text-xl font-bold text-gray-900">{t('languages.experience.heading')}</h2>

        {isLoading ? (
          <p className="mt-3 text-sm text-gray-400">{t('languages.loading')}</p>
        ) : loadError ? (
          <div className="mt-3 flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{t('languages.errors.loadFailed')}</span>
            <button type="button" onClick={load} className="font-semibold underline">
              {t('languages.errors.retry')}
            </button>
          </div>
        ) : (
          <>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <SettingCard
                badge="Aa"
                badgeClass="bg-purple-600"
                title={t('languages.experience.appLanguage.title')}
                subtitle={t('languages.experience.appLanguage.subtitle')}
                control={
                  <select
                    value="es"
                    onChange={(event) => {
                      if (event.target.value !== 'es') {
                        pushToast({
                          title: t('languages.toasts.appLanguageComingSoon.title'),
                          body: t('languages.toasts.appLanguageComingSoon.body'),
                        })
                      }
                    }}
                    className="shrink-0 rounded-lg border border-gray-300 px-2 py-1.5 text-xs focus:border-brand-500 focus:outline-none"
                  >
                    <option value="es">{t('languages.experience.appLanguage.spanishOption')}</option>
                    {LANGUAGES.filter((language) => language.code !== 'es').map((language) => (
                      <option key={language.code} value={language.code}>
                        {t(`common:languageNames.${language.code}`)}
                      </option>
                    ))}
                  </select>
                }
              />

              <SettingCard
                badge="Aa"
                badgeClass="bg-brand-600"
                title={t('languages.experience.autoTranslate.title')}
                subtitle={t('languages.experience.autoTranslate.subtitle')}
                control={
                  <Toggle
                    checked={autoTranslate}
                    disabled={isSaving}
                    onChange={(next) => void save({ autoTranslate: next })}
                    label={t('languages.experience.autoTranslate.title')}
                  />
                }
              />

              <SettingCard
                badge="Aa"
                badgeClass="bg-purple-900"
                title={t('languages.experience.showOriginal.title')}
                subtitle={t('languages.experience.showOriginal.subtitle')}
                control={
                  <Toggle
                    checked={showOriginalAlways}
                    disabled={isSaving}
                    onChange={(next) => void save({ showOriginalAlways: next })}
                    label={t('languages.experience.showOriginal.toggleLabel')}
                  />
                }
              />
            </div>

            {!autoTranslate && (
              <p className="mt-3 rounded-lg bg-amber-50 px-4 py-2 text-xs text-amber-800">
                {t('languages.experience.autoTranslateOffNotice')}
              </p>
            )}
          </>
        )}

        <h2 className="mt-7 text-xl font-bold text-gray-900">{t('languages.demo.heading')}</h2>

        <section className="mt-3 rounded-2xl border border-gray-200 bg-white p-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-start">
            <div className="flex shrink-0 flex-col items-center md:w-40">
              <PhotoPlaceholder tone="rose" className="h-24 w-24 rounded-full" />
              <p className="mt-2 text-lg font-bold text-gray-900">{t(DEMO.speaker)}</p>
              <p className="text-xs text-gray-500">{t(DEMO.speaksLabel)}</p>
            </div>

            <div className="min-w-0 flex-1 space-y-5">
              <div>
                <p className="text-xs font-semibold text-gray-700">{t('languages.demo.sentLabel')}</p>
                <div className="mt-1 rounded-xl bg-gray-100 px-4 py-3">
                  <p dir="auto" className="text-sm text-gray-900">
                    {t(DEMO.sent)}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">{t(DEMO.sentCaption)}</p>
                </div>
              </div>

              <div>
                <p className="text-end text-xs font-semibold text-gray-700">{t('languages.demo.receivedLabel')}</p>
                <div className="mt-1 rounded-xl bg-brand-50 px-4 py-3">
                  <p className="text-sm text-gray-900">{t(DEMO.received)}</p>
                  <p className="mt-1 text-xs text-gray-500">{t(DEMO.receivedCaption)}</p>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-5 text-xs text-gray-500 italic">{t('languages.demo.footnote')}</p>
        </section>

        <div className="mt-7 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold text-gray-900">{t('languages.available.heading')}</h2>
          <p className="text-xs text-gray-500">
            {t('languages.available.countSummary', { active: activeCount, total: LANGUAGE_CATALOG.length })}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {LANGUAGE_CATALOG.map((language) => {
            const isSupported = SUPPORTED_CODES.has(language.code)
            const isSelected = primaryLanguage === language.code
            return (
              <button
                key={language.code}
                type="button"
                onClick={() => selectLanguage(language.code, language.nativeName)}
                disabled={isSaving || loadError}
                title={
                  isSupported
                    ? t('languages.available.receiveIn', {
                        language: t(`common:languageNames.${language.code}`).toLowerCase(),
                      })
                    : t('languages.available.comingSoonTitle', {
                        language: t(`common:languageNames.${language.code}`),
                      })
                }
                className={`rounded-full px-4 py-2 text-sm transition disabled:opacity-60 ${
                  isSelected
                    ? 'bg-brand-600 font-semibold text-white'
                    : isSupported
                      ? 'bg-brand-50 text-brand-800 hover:bg-brand-100'
                      : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                }`}
              >
                {language.nativeName}
              </button>
            )
          })}
        </div>

        <p className="mt-4 text-xs text-gray-500">{t('languages.available.footnote')}</p>
      </main>
    </AppShell>
  )
}
