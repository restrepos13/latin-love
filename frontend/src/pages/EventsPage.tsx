import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AdminShell } from '../components/admin/AdminShell'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import type { EventInput, EventItem } from '../types'

const EMPTY_FORM: EventInput = {
  title: '',
  description: '',
  location: '',
  startsAt: '',
  imageUrl: '',
  active: true,
}

function toDatetimeLocal(iso: string): string {
  // <input type="datetime-local"> espera "YYYY-MM-DDTHH:mm" en hora local, no UTC.
  const date = new Date(iso)
  const offsetMs = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16)
}

export function EventsPage() {
  const user = useAuthStore((state) => state.user)
  const isDev = user?.role === 'DEV'

  const [events, setEvents] = useState<EventItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<EventInput>(EMPTY_FORM)
  const [isSaving, setIsSaving] = useState(false)

  function load() {
    setIsLoading(true)
    setError(null)
    api
      .get<EventItem[]>('/admin/events')
      .then((res) => setEvents(res.data))
      .catch(() => setError('No se pudieron cargar los eventos.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  function startCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setShowForm(true)
  }

  function startEdit(event: EventItem) {
    setEditingId(event.id)
    setForm({
      title: event.title,
      description: event.description,
      location: event.location,
      startsAt: toDatetimeLocal(event.startsAt),
      imageUrl: event.imageUrl ?? '',
      active: event.active,
    })
    setShowForm(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setIsSaving(true)
    try {
      const payload = {
        ...form,
        startsAt: new Date(form.startsAt).toISOString(),
        imageUrl: form.imageUrl?.trim() || undefined,
      }
      if (editingId) {
        await api.put(`/admin/events/${editingId}`, payload)
      } else {
        await api.post('/admin/events', payload)
      }
      setShowForm(false)
      load()
    } catch {
      setError('No se pudo guardar el evento. Revisa los campos.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('¿Borrar este evento?')) return
    setError(null)
    try {
      await api.delete(`/admin/events/${id}`)
      setEvents((current) => current.filter((event) => event.id !== id))
    } catch {
      setError('No se pudo borrar el evento.')
    }
  }

  return (
    <AdminShell>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <div className="mt-1 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-brand-600">📅 Eventos</h1>
          {isDev && !showForm && (
            <button
              type="button"
              onClick={startCreate}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              + Nuevo evento
            </button>
          )}
        </div>
        {/* La versión anterior decía "requiere acceso DEV", revelando que hay
            otro nivel de permisos por encima. La descripción es ahora la misma
            para todos y solo habla del producto: quien no puede editar
            simplemente no ve el botón. */}
        <p className="mt-1 text-sm text-gray-500">
          El evento activo más próximo se muestra en la tarjeta "Próximo para ti" de Explorar.
        </p>

        {error && !showForm && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        {showForm && (
          <form onSubmit={handleSubmit} className="mt-6 rounded-xl bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-gray-800">{editingId ? 'Editar evento' : 'Nuevo evento'}</h2>
            {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="font-medium text-gray-700">Título</span>
                <input
                  required
                  maxLength={150}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-gray-700">Ubicación</span>
                <input
                  required
                  maxLength={150}
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-gray-700">Fecha y hora</span>
                <input
                  required
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-gray-700">Imagen (URL, opcional)</span>
                <input
                  value={form.imageUrl}
                  onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  placeholder="https://..."
                />
              </label>
              <label className="col-span-full block text-sm">
                <span className="font-medium text-gray-700">Descripción</span>
                <textarea
                  required
                  maxLength={2000}
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                />
                <span className="font-medium text-gray-700">Activo (visible en Explorar)</span>
              </label>
            </div>
            <div className="mt-4 flex gap-3">
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {isSaving ? 'Guardando...' : 'Guardar'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        <div className="mt-6 space-y-3">
          {isLoading && <p className="text-gray-500">Cargando...</p>}
          {!isLoading && events.length === 0 && <p className="text-gray-500">No hay eventos todavía.</p>}
          {events.map((event) => (
            <div key={event.id} className="rounded-xl bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-gray-900">{event.title}</p>
                    {!event.active && (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">Inactivo</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-gray-500">
                    {new Date(event.startsAt).toLocaleString('es-ES', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}{' '}
                    · {event.location}
                  </p>
                  <p className="mt-2 text-sm text-gray-600">{event.description}</p>
                </div>
                {isDev && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(event)}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(event.id)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Borrar
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
    </AdminShell>
  )
}
