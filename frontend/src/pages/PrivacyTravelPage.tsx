import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { useToastStore } from '../stores/toastStore'
import type { CitySuggestion, Profile } from '../types'

export function PrivacyTravelPage() {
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
        title: next ? 'Perfil visible' : 'Perfil oculto',
        body: next
          ? 'Vuelves a aparecer en Descubrir y Explorar.'
          : 'Ya no le apareces a gente nueva. Tus chats siguen igual.',
      })
    } catch (err) {
      setDiscoverable(!next)
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: 'No se pudo guardar', body: message ?? 'Intenta de nuevo.' })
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
      pushToast({ title: 'Modo viaje activo', body: `Ahora exploras desde ${city.name}.` })
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: 'No se pudo activar', body: message ?? 'Intenta de nuevo.' })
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
      pushToast({ title: 'Modo viaje desactivado', body: 'Volviste a tu ubicación real.' })
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: 'No se pudo desactivar', body: message ?? 'Intenta de nuevo.' })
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
            aria-label="Volver"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            ←
          </Link>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-yellow-500 text-lg text-white">
            🔒
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">Privacidad y viajes</h1>
            <p className="text-sm text-gray-500">Controla tu visibilidad o explora otra ciudad.</p>
          </div>
        </div>

        {isLoading ? (
          <p className="mt-6 text-sm text-gray-400">Cargando...</p>
        ) : (
          <>
            <section className="mt-6 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-gray-800">Visibilidad de mi perfil</h2>

              <label className="mt-3 flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={discoverable}
                  disabled={isSavingVisibility}
                  onChange={(event) => void saveVisibility(event.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                />
                <span className="text-sm text-gray-700">
                  Aparecer en Descubrir y Explorar
                  <span className="mt-0.5 block text-xs text-gray-400">
                    Si lo apagas dejas de aparecerle a gente nueva, pero tus matches y
                    conversaciones actuales siguen funcionando igual.
                  </span>
                </span>
              </label>

              {!discoverable && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Tu perfil está oculto. No te va a llegar gente nueva mientras siga así.
                </p>
              )}
            </section>

            <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-gray-800">Modo viaje</h2>
              <p className="mt-1 text-xs text-gray-500">
                Explora perfiles de otra ciudad antes de llegar. Solo cambia desde dónde se miden
                las distancias que ves; tu ubicación real no se modifica.
              </p>

              {travelCity ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-blue-50 px-4 py-3">
                  <div className="text-sm text-blue-900">
                    <span className="font-semibold">✈️ {travelCity}</span>
                    {travelCountry && <span className="text-blue-900/70">, {travelCountry}</span>}
                    <span className="mt-0.5 block text-xs text-blue-900/70">
                      Estás explorando desde acá.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void clearTravel()}
                    disabled={isSavingTravel}
                    className="rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-60"
                  >
                    Volver a mi ubicación
                  </button>
                </div>
              ) : (
                <div className="mt-3">
                  <input
                    value={cityQuery}
                    onChange={(event) => setCityQuery(event.target.value)}
                    placeholder="Busca una ciudad..."
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  />

                  {isSearching && <p className="mt-2 text-xs text-gray-400">Buscando...</p>}

                  {!isSearching && cityQuery.trim().length >= 2 && suggestions.length === 0 && (
                    <p className="mt-2 text-xs text-gray-400">Ninguna ciudad coincide.</p>
                  )}

                  {suggestions.length > 0 && (
                    <ul className="mt-2 divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200">
                      {suggestions.map((city) => (
                        <li key={city.id}>
                          <button
                            type="button"
                            onClick={() => void activateTravel(city)}
                            disabled={isSavingTravel}
                            className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-gray-50 disabled:opacity-60"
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
