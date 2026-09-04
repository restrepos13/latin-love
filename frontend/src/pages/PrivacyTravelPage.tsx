import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useTranslation } from 'react-i18next'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { useToastStore } from '../stores/toastStore'
import type { CitySuggestion, Profile } from '../types'

export function PrivacyTravelPage() {
  const { t } = useTranslation('settingsHub')
  const pushToast = useToastStore((state) => state.push)

  const [isLoading, setIsLoading] = useState(true)
  const [discoverable, setDiscoverable] = useState(true)
  const [isSavingVisibility, setIsSavingVisibility] = useState(false)

  const [travelCity, setTravelCity] = useState<string | null>(null)
  const [travelCountry, setTravelCountry] = useState<string | null>(null)
  const [isSavingTravel, setIsSavingTravel] = useState(false)

  const [cityQuery, setCityQuery] = useState('')
  const [suggestions, setSuggestions] = useState<CitySuggestion[]>([])
  const [isSearching, setIsSearching] = useState(false)
  // Cada búsqueda lleva un número: si una respuesta lenta llega después de una
  // más nueva, se descarta en vez de pisar los resultados correctos.
  const searchSeq = useRef(0)

  useEffect(() => {
    async function load() {
      try {
        const { data } = await api.get<Profile | null>('/profile/me')
        if (data) {
          setDiscoverable(data.discoverable)
          setTravelCity(data.travelCity)
          setTravelCountry(data.travelCountry)
        }
      } finally {
        setIsLoading(false)
      }
    }
    void load()
  }, [])

  // El endpoint exige 2 caracteres mínimo; por debajo de eso ni se llama.
  useEffect(() => {
    const query = cityQuery.trim()
    if (query.length < 2) {
      setSuggestions([])
      return
    }

    const seq = ++searchSeq.current
    const timer = setTimeout(async () => {
      setIsSearching(true)
      try {
        const { data } = await api.get<CitySuggestion[]>('/locations/cities', { params: { q: query } })
        if (seq === searchSeq.current) setSuggestions(data)
      } catch {
        if (seq === searchSeq.current) setSuggestions([])
      } finally {
        if (seq === searchSeq.current) setIsSearching(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [cityQuery])

  async function saveVisibility(next: boolean) {
    setDiscoverable(next)
    setIsSavingVisibility(true)
    try {
      await api.patch('/profile/me/privacy', { discoverable: next })
      pushToast({
        title: next ? t('privacyTravel.toasts.visibilityOn.title') : t('privacyTravel.toasts.visibilityOff.title'),
        body: next
          ? t('privacyTravel.toasts.visibilityOn.body')
          : t('privacyTravel.toasts.visibilityOff.body'),
      })
    } catch (err) {
      setDiscoverable(!next)
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: t('privacyTravel.toasts.saveFailed.title'), body: message ?? t('privacyTravel.toasts.saveFailed.body') })
    } finally {
      setIsSavingVisibility(false)
    }
  }

  async function activateTravel(city: CitySuggestion) {
    setIsSavingTravel(true)
    try {
      await api.put('/profile/me/travel', {
        city: city.name,
        country: city.countryName,
        lat: city.lat,
        lng: city.lng,
      })
      setTravelCity(city.name)
      setTravelCountry(city.countryName)
      setCityQuery('')
      setSuggestions([])
      pushToast({ title: t('privacyTravel.toasts.travelOn.title'), body: t('privacyTravel.toasts.travelOn.body', { city: city.name }) })
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: t('privacyTravel.toasts.travelActivateFailed.title'), body: message ?? t('privacyTravel.toasts.travelActivateFailed.body') })
    } finally {
      setIsSavingTravel(false)
    }
  }

  async function clearTravel() {
    setIsSavingTravel(true)
    try {
      await api.delete('/profile/me/travel')
      setTravelCity(null)
      setTravelCountry(null)
      pushToast({ title: t('privacyTravel.toasts.travelOff.title'), body: t('privacyTravel.toasts.travelOff.body') })
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: t('privacyTravel.toasts.travelDeactivateFailed.title'), body: message ?? t('privacyTravel.toasts.travelDeactivateFailed.body') })
    } finally {
      setIsSavingTravel(false)
    }
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-2xl p-6">
        <div className="flex items-center gap-3">
          <Link
            to="/advanced-features"
            aria-label={t('privacyTravel.back')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            <span className="inline-block rtl:rotate-180">←</span>
          </Link>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-yellow-500 text-lg text-white">
            🔒
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">{t('privacyTravel.title')}</h1>
            <p className="text-sm text-gray-500">{t('privacyTravel.subtitle')}</p>
          </div>
        </div>

        {isLoading ? (
          <p className="mt-6 text-sm text-gray-400">{t('privacyTravel.loading')}</p>
        ) : (
          <>
            <section className="mt-6 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-gray-800">{t('privacyTravel.visibility.heading')}</h2>

              <label className="mt-3 flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={discoverable}
                  disabled={isSavingVisibility}
                  onChange={(event) => void saveVisibility(event.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="text-sm text-gray-700">
                  {t('privacyTravel.visibility.label')}
                  <span className="mt-0.5 block text-xs text-gray-400">
                    {t('privacyTravel.visibility.hint')}
                  </span>
                </span>
              </label>

              {!discoverable && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {t('privacyTravel.visibility.hiddenNotice')}
                </p>
              )}
            </section>

            <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-gray-800">{t('privacyTravel.travel.heading')}</h2>
              <p className="mt-1 text-xs text-gray-500">{t('privacyTravel.travel.description')}</p>

              {travelCity ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-blue-50 px-4 py-3">
                  <div className="text-sm text-blue-900">
                    <span className="font-semibold">✈️ {travelCity}</span>
                    {travelCountry && <span className="text-blue-900/70">, {travelCountry}</span>}
                    <span className="mt-0.5 block text-xs text-blue-900/70">
                      {t('privacyTravel.travel.exploringFromHere')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void clearTravel()}
                    disabled={isSavingTravel}
                    className="rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-60"
                  >
                    {t('privacyTravel.travel.returnToMyLocation')}
                  </button>
                </div>
              ) : (
                <div className="mt-3">
                  <input
                    value={cityQuery}
                    onChange={(event) => setCityQuery(event.target.value)}
                    placeholder={t('privacyTravel.travel.searchPlaceholder')}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  />

                  {isSearching && <p className="mt-2 text-xs text-gray-400">{t('privacyTravel.travel.searching')}</p>}

                  {!isSearching && cityQuery.trim().length >= 2 && suggestions.length === 0 && (
                    <p className="mt-2 text-xs text-gray-400">{t('privacyTravel.travel.noMatches')}</p>
                  )}

                  {suggestions.length > 0 && (
                    <ul className="mt-2 divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200">
                      {suggestions.map((city) => (
                        <li key={city.id}>
                          <button
                            type="button"
                            onClick={() => void activateTravel(city)}
                            disabled={isSavingTravel}
                            className="flex w-full items-center justify-between px-4 py-2 text-start text-sm hover:bg-gray-50 disabled:opacity-60"
                          >
                            <span className="text-gray-800">{city.name}</span>
                            <span className="text-xs text-gray-400">{city.countryName}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </AppShell>
  )
}
