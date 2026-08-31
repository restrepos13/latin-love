import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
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
const DEMO = {
  speaker: 'Amira',
  speaksLabel: 'Habla العربية',
  sent: 'مرحباً خوسيه! سعيدة بلقائك. هل الموسيقى جزء مهم من حياتك؟',
  sentCaption: 'Traducido automáticamente del árabe',
  received: '¡Hola, José! Me alegra conocerte. ¿La música es una parte importante de tu vida?',
  receivedCaption: 'Traducido automáticamente al español',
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
  const pushToast = useToastStore((state) => state.push)

  const [isLoading, setIsLoading] = useState(true)
  const [primaryLanguage, setPrimaryLanguage] = useState<string | null>(null)
  const [autoTranslate, setAutoTranslate] = useState(true)
  const [showOriginalAlways, setShowOriginalAlways] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        const { data } = await api.get<Profile | null>('/profile/me')
        if (data) {
          setPrimaryLanguage(data.primaryLanguage)
          setAutoTranslate(data.autoTranslate)
          setShowOriginalAlways(data.showOriginalAlways)
        }
      } finally {
        setIsLoading(false)
      }
    }
    void load()
  }, [])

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
      pushToast({ title: 'No se pudo guardar', body: message ?? 'Intenta de nuevo.' })
    } finally {
      setIsSaving(false)
    }
  }

  function selectLanguage(code: string, nativeName: string) {
    if (!SUPPORTED_CODES.has(code)) {
      pushToast({
        title: 'Próximamente',
        body: `${nativeName} todavía no está disponible. Por ahora puedes elegir entre los idiomas activos.`,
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
            aria-label="Volver"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            ←
          </Link>
          <h1 className="text-3xl font-extrabold text-gray-900">Idioma y traducción</h1>
        </div>

        <section className="relative mt-5 overflow-hidden rounded-2xl bg-gradient-to-r from-brand-900 via-brand-800 to-brand-700 px-7 py-7">
          <div className="relative z-10 max-w-2xl">
            <p className="text-xs font-bold tracking-widest text-brand-200 uppercase">
              Latin Love Translate
            </p>
            <h2 className="mt-2 text-3xl leading-tight font-extrabold text-white">
              Cada persona escribe
              <br />
              <span className="italic">en su propio idioma.</span>
            </h2>
            <p className="mt-3 text-sm text-white/80">
              La conversación aparece traducida para ambos, sin copiar textos ni salir del chat. El
              mensaje original siempre puede consultarse.
            </p>
          </div>
          {/* Degradado decorativo donde el diseño lleva una foto — se cambia por
              un <img> cuando exista el asset. aria-hidden porque no aporta nada
              a quien usa lector de pantalla. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 bg-gradient-to-l from-brand-500/40 to-transparent md:block"
          />
        </section>

        <h2 className="mt-7 text-xl font-bold text-gray-900">Tu experiencia de idioma</h2>

        {isLoading ? (
          <p className="mt-3 text-sm text-gray-400">Cargando...</p>
        ) : (
          <>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <SettingCard
                badge="Aa"
                badgeClass="bg-purple-600"
                title="Idioma de Latin Love"
                subtitle="Menús, botones y notificaciones"
                control={
                  <select
                    value="es"
                    onChange={(event) => {
                      if (event.target.value !== 'es') {
                        pushToast({
                          title: 'Próximamente',
                          body: 'Por ahora los menús y botones de Latin Love están solo en español.',
                        })
                      }
                    }}
                    className="shrink-0 rounded-lg border border-gray-300 px-2 py-1.5 text-xs focus:border-brand-500 focus:outline-none"
                  >
                    <option value="es">Español</option>
                    {LANGUAGES.filter((language) => language.code !== 'es').map((language) => (
                      <option key={language.code} value={language.code}>
                        {language.spanishName}
                      </option>
                    ))}
                  </select>
                }
              />

              <SettingCard
                badge="Aa"
                badgeClass="bg-brand-600"
                title="Traducir mensajes automáticamente"
                subtitle="Detecta el idioma de cada persona"
                control={
                  <Toggle
                    checked={autoTranslate}
                    disabled={isSaving}
                    onChange={(next) => void save({ autoTranslate: next })}
                    label="Traducir mensajes automáticamente"
                  />
                }
              />

              <SettingCard
                badge="Aa"
                badgeClass="bg-purple-900"
                title="Mostrar siempre el original"
                subtitle="Debajo de cada mensaje traducido"
                control={
                  <Toggle
                    checked={showOriginalAlways}
                    disabled={isSaving}
                    onChange={(next) => void save({ showOriginalAlways: next })}
                    label="Mostrar siempre el mensaje original"
                  />
                }
              />
            </div>

            {!autoTranslate && (
              <p className="mt-3 rounded-lg bg-amber-50 px-4 py-2 text-xs text-amber-800">
                La traducción automática está apagada: vas a recibir cada mensaje tal cual lo
                escribió la otra persona.
              </p>
            )}
          </>
        )}

        <h2 className="mt-7 text-xl font-bold text-gray-900">Así funciona una conversación</h2>

        <section className="mt-3 rounded-2xl border border-gray-200 bg-white p-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-start">
            <div className="flex shrink-0 flex-col items-center md:w-40">
              <PhotoPlaceholder tone="rose" className="h-24 w-24 rounded-full" />
              <p className="mt-2 text-lg font-bold text-gray-900">{DEMO.speaker}</p>
              <p className="text-xs text-gray-500">{DEMO.speaksLabel}</p>
            </div>

            <div className="min-w-0 flex-1 space-y-5">
              <div>
                <p className="text-xs font-semibold text-gray-700">Mensaje enviado</p>
                <div className="mt-1 rounded-xl bg-gray-100 px-4 py-3">
                  <p dir="auto" className="text-sm text-gray-900">
                    {DEMO.sent}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">{DEMO.sentCaption}</p>
                </div>
              </div>

              <div>
                <p className="text-right text-xs font-semibold text-gray-700">Mensaje recibido</p>
                <div className="mt-1 rounded-xl bg-brand-50 px-4 py-3">
                  <p className="text-sm text-gray-900">{DEMO.received}</p>
                  <p className="mt-1 text-xs text-gray-500">{DEMO.receivedCaption}</p>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-5 text-xs text-gray-500 italic">
            Cada persona ve la conversación en su idioma elegido.
          </p>
        </section>

        <div className="mt-7 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold text-gray-900">Idiomas disponibles</h2>
          <p className="text-xs text-gray-500">
            {activeCount} activos de {LANGUAGE_CATALOG.length} preparados en la experiencia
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
                disabled={isSaving}
                title={
                  isSupported
                    ? `Recibir mis mensajes en ${language.spanishName.toLowerCase()}`
                    : `${language.spanishName} — próximamente`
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

        <p className="mt-4 text-xs text-gray-500">
          Los idiomas en color ya traducen tus conversaciones. El resto está preparado en la
          interfaz y se irá activando más adelante.
        </p>
      </main>
    </AppShell>
  )
}
