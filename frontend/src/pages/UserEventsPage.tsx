import { useEffect, useMemo, useState } from 'react'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { useToastStore } from '../stores/toastStore'
import type { EventCategory, EventListItem } from '../types'

const CATEGORY_LABELS: Record<EventCategory, string> = {
  SOLTEROS: 'Solteros',
  DIVORCIADOS: 'Divorciados',
  AMISTAD: 'Amistad',
  NEGOCIOS: 'Negocios',
}

const CATEGORY_BADGE_CLASSES: Record<EventCategory, string> = {
  SOLTEROS: 'bg-rose-600',
  DIVORCIADOS: 'bg-amber-500',
  AMISTAD: 'bg-teal-500',
  NEGOCIOS: 'bg-blue-600',
}

const CATEGORY_FILTERS: Array<EventCategory | 'ALL'> = ['ALL', 'SOLTEROS', 'DIVORCIADOS', 'AMISTAD', 'NEGOCIOS']

const MONTH_ABBR = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

function formatDateBadge(iso: string): string {
  const date = new Date(iso)
  return `${date.getDate()} ${MONTH_ABBR[date.getMonth()]}`
}

function formatEventTime(iso: string): string {
  const date = new Date(iso)
  const hours24 = date.getHours()
  const minutes = date.getMinutes()
  const suffix = hours24 >= 12 ? 'p.m.' : 'a.m.'
  const hours = hours24 % 12 === 0 ? 12 : hours24 % 12
  return `${hours}:${minutes.toString().padStart(2, '0')} ${suffix}`
}

export function UserEventsPage() {
  const pushToast = useToastStore((state) => state.push)
  const [events, setEvents] = useState<EventListItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | 'ALL'>('ALL')
  const [countryFilter, setCountryFilter] = useState<string>('ALL')

  function load() {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<EventListItem[]>('/events')
      .then((res) => setEvents(res.data))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  const countries = useMemo(() => {
    const set = new Set<string>()
    events.forEach((event) => {
      if (event.country) set.add(event.country)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))
  }, [events])

  const filteredEvents = useMemo(
    () =>
      events.filter((event) => {
        const matchesCategory = categoryFilter === 'ALL' || event.category === categoryFilter
        const matchesCountry = countryFilter === 'ALL' || event.country === countryFilter
        return matchesCategory && matchesCountry
      }),
    [events, categoryFilter, countryFilter],
  )

  function notifyComingSoon(action: 'publish' | 'reserve') {
    pushToast({
      title: 'Muy pronto',
      body:
        action === 'publish'
          ? 'Publicar tus propios eventos todavía no está disponible.'
          : 'Reservar cupo en eventos todavía no está disponible.',
    })
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-6xl p-6">
        <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-8 py-10 text-white">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold tracking-widest text-brand-200 uppercase">
                De la pantalla a la vida real
              </p>
              <h1 className="mt-3 max-w-lg text-3xl leading-tight font-extrabold">
                Eventos creados por personas, para personas.
              </h1>
              <p className="mt-3 max-w-md text-sm text-white/80">
                Encuentra planes reales para conocer gente nueva, conectar con tu comunidad y vivir experiencias
                fuera de la app.
              </p>
            </div>
            <button
              type="button"
              onClick={() => notifyComingSoon('publish')}
              className="shrink-0 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-700 hover:bg-brand-50"
            >
              + Publicar un Evento
            </button>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xl font-extrabold text-gray-900">Encuentros para cada etapa</h2>
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 focus:border-brand-500 focus:outline-none"
          >
            <option value="ALL">Todos los países</option>
            {countries.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {CATEGORY_FILTERS.map((category) => {
            const isActive = categoryFilter === category
            const label = category === 'ALL' ? 'Todos' : CATEGORY_LABELS[category]
            return (
              <button
                key={category}
                type="button"
                onClick={() => setCategoryFilter(category)}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                  isActive
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>

        <div className="mt-6">
          {isLoading && <p className="text-gray-500">Cargando eventos...</p>}
          {!isLoading && loadError && (
            <div className="flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              <span>No se pudieron cargar los eventos.</span>
              <button type="button" onClick={load} className="font-semibold underline">
                Reintentar
              </button>
            </div>
          )}
          {!isLoading && !loadError && filteredEvents.length === 0 && (
            <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
              <p className="text-4xl" aria-hidden>
                🎉
              </p>
              <p className="mt-3 font-semibold text-gray-800">
                {events.length === 0 ? 'Todavía no hay eventos publicados.' : 'No hay eventos con estos filtros.'}
              </p>
              <p className="mt-1 text-sm text-gray-500">
                {events.length === 0
                  ? 'Vuelve pronto para ver planes creados por la comunidad.'
                  : 'Prueba con otra categoría o país.'}
              </p>
            </div>
          )}

          {!isLoading && filteredEvents.length > 0 && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredEvents.map((event) => (
                <div key={event.id} className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm">
                  <div className="relative h-40 w-full shrink-0">
                    {event.imageUrl ? (
                      <img src={event.imageUrl} alt={event.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-gray-200 to-gray-300">
                        <span className="text-3xl" aria-hidden>
                          🎉
                        </span>
                      </div>
                    )}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="rounded-lg bg-white px-2 py-1 text-xs font-extrabold text-gray-900 shadow-sm">
                        {formatDateBadge(event.startsAt)}
                      </span>
                      {event.category && (
                        <span
                          className={`rounded-lg px-2 py-1 text-xs font-bold text-white shadow-sm ${CATEGORY_BADGE_CLASSES[event.category]}`}
                        >
                          {CATEGORY_LABELS[event.category]}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    {event.organizer && (
                      <div className="mb-2 flex items-center gap-2">
                        <div className="h-6 w-6 shrink-0 overflow-hidden rounded-full bg-gray-200">
                          {event.organizer.photoUrl ? (
                            <img
                              src={event.organizer.photoUrl}
                              alt={event.organizer.name}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <span className="truncate text-xs font-semibold text-gray-500">{event.organizer.name}</span>
                      </div>
                    )}

                    <h3 className="font-bold text-gray-900">{event.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-gray-600">{event.description}</p>

                    <p className="mt-3 text-xs text-gray-500">
                      📍 {event.location} · 🕐 {formatEventTime(event.startsAt)}
                    </p>

                    {event.capacity != null && (
                      <p className="mt-1 text-xs font-semibold text-brand-600">
                        {event.capacity} lugares disponibles
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => notifyComingSoon('reserve')}
                      className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      Reservar evento
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </AppShell>
  )
}
