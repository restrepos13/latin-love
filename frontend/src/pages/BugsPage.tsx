import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminShell } from '../components/admin/AdminShell'
import { api } from '../lib/api'
import type { BugStatus, ErrorLogEntry, ErrorLogSummary } from '../types'

const TABS: { label: string; value: BugStatus | 'ALL' }[] = [
  { label: 'Activos', value: 'OPEN' },
  { label: 'Resueltos', value: 'RESOLVED' },
  { label: 'Ignorados', value: 'IGNORED' },
  { label: 'Todos', value: 'ALL' },
]

const STATUS_BADGE: Record<BugStatus, string> = {
  OPEN: 'bg-red-100 text-red-700',
  INVESTIGATING: 'bg-yellow-100 text-yellow-700',
  RESOLVED: 'bg-green-100 text-green-700',
  IGNORED: 'bg-gray-100 text-gray-500',
}

const STATUS_LABEL: Record<BugStatus, string> = {
  OPEN: 'Abierto',
  INVESTIGATING: 'Investigando',
  RESOLVED: 'Resuelto',
  IGNORED: 'Ignorado',
}

// Qué acciones tiene sentido ofrecer desde cada estado — evita mostrar por
// ejemplo "Reabrir" en un bug que ya está abierto.
const NEXT_ACTIONS: Record<BugStatus, { label: string; next: BugStatus }[]> = {
  OPEN: [
    { label: 'Investigar', next: 'INVESTIGATING' },
    { label: 'Resolver', next: 'RESOLVED' },
    { label: 'Ignorar', next: 'IGNORED' },
  ],
  INVESTIGATING: [
    { label: 'Resolver', next: 'RESOLVED' },
    { label: 'Reabrir', next: 'OPEN' },
  ],
  RESOLVED: [{ label: 'Reabrir', next: 'OPEN' }],
  IGNORED: [{ label: 'Reabrir', next: 'OPEN' }],
}

export function BugsPage() {
  const [tab, setTab] = useState<BugStatus | 'ALL'>('OPEN')
  const [errors, setErrors] = useState<ErrorLogSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  // El stack de cada error puede pesar varios KB — se pide solo al abrir el
  // detalle de uno puntual (GET /admin/errors/:id), no junto con la lista.
  const [stacksById, setStacksById] = useState<Record<string, string | null>>({})
  const [error, setError] = useState<string | null>(null)
  const [diagnosisById, setDiagnosisById] = useState<Record<string, string | null>>({})
  const [diagnosingId, setDiagnosingId] = useState<string | null>(null)

  function load() {
    setIsLoading(true)
    setError(null)
    api
      .get<ErrorLogSummary[]>('/admin/errors', { params: { status: tab } })
      .then((res) => setErrors(res.data))
      .catch(() => setError('No se pudieron cargar los errores.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  async function toggleDetail(id: string) {
    if (expandedId === id) {
      setExpandedId(null)
      return
    }
    setExpandedId(id)
    if (!(id in stacksById)) {
      try {
        const { data } = await api.get<ErrorLogEntry>(`/admin/errors/${id}`)
        setStacksById((current) => ({ ...current, [id]: data.stack }))
      } catch {
        setError('No se pudo cargar el detalle de este error.')
        setExpandedId(null)
      }
    }
  }

  async function changeStatus(id: string, status: BugStatus) {
    setError(null)
    try {
      await api.patch(`/admin/errors/${id}/status`, { status })
      // Si el nuevo estado ya no pertenece al tab activo, la fila desaparece de
      // la vista actual en vez de quedar mostrando un estado viejo.
      setErrors((current) =>
        current
          .map((error) => (error.id === id ? { ...error, status } : error))
          .filter((error) => tab === 'ALL' || error.status === tab || (tab === 'OPEN' && error.status === 'INVESTIGATING'))
      )
    } catch {
      setError('No se pudo cambiar el estado.')
    }
  }

  async function diagnose(id: string) {
    setDiagnosingId(id)
    setError(null)
    try {
      const { data } = await api.post<{ diagnosis: string | null }>(`/admin/errors/${id}/diagnose`)
      setDiagnosisById((current) => ({ ...current, [id]: data.diagnosis }))
    } catch {
      setError('No se pudo generar el diagnóstico.')
    } finally {
      setDiagnosingId(null)
    }
  }

  async function dismiss(id: string) {
    // Borra el registro de forma permanente — a diferencia de "Ignorar" (que
    // solo cambia el estado y se puede reabrir), esto no tiene vuelta atrás.
    if (!window.confirm('¿Descartar este error para siempre? No se puede deshacer.')) return
    setError(null)
    try {
      await api.delete(`/admin/errors/${id}`)
      setErrors((current) => current.filter((error) => error.id !== id))
    } catch {
      setError('No se pudo descartar el error.')
    }
  }

  return (
    <AdminShell>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <div className="mt-1 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-brand-600">Errores y bugs</h1>
          <button type="button" onClick={load} className="text-sm font-semibold text-brand-600 hover:text-brand-700">
            Actualizar
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Errores inesperados (500) capturados automáticamente en el servidor. El mismo error
          ocurriendo varias veces suma un contador en una sola fila en vez de repetirse. Nunca
          incluyen el cuerpo del request (podría traer contraseñas u otros datos sensibles), solo lo
          necesario para ubicarlos y reproducirlos.
        </p>

        <div className="mt-4 flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTab(t.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                tab === t.value ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 shadow-sm hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>
        )}
        {isLoading && <p className="mt-4 text-gray-500">Cargando...</p>}
        {!isLoading && !error && errors.length === 0 && <p className="mt-4 text-gray-500">Nada por acá. 🎉</p>}

        <ul className="mt-3 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
          {errors.map((error) => (
            <li key={error.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-gray-800">{error.message}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[error.status]}`}>
                      {STATUS_LABEL[error.status]}
                    </span>
                    {error.occurrenceCount > 1 && (
                      <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">
                        ×{error.occurrenceCount}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-gray-400">
                    {error.method ?? '—'} {error.path ?? ''} · última vez {new Date(error.lastSeenAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(error.id)}
                  className="shrink-0 text-xs font-semibold text-gray-400 hover:text-gray-600"
                >
                  Descartar
                </button>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggleDetail(error.id)}
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  {expandedId === error.id ? 'Ocultar detalle' : 'Ver detalle'}
                </button>
                <button
                  type="button"
                  onClick={() => diagnose(error.id)}
                  disabled={diagnosingId === error.id}
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
                >
                  {diagnosingId === error.id ? 'Diagnosticando...' : 'Diagnosticar con IA'}
                </button>
                {NEXT_ACTIONS[error.status].map((action) => (
                  <button
                    key={action.next}
                    type="button"
                    onClick={() => changeStatus(error.id, action.next)}
                    className="text-xs font-semibold text-gray-500 hover:text-gray-700"
                  >
                    {action.label}
                  </button>
                ))}
              </div>

              {expandedId === error.id && (
                <pre className="mt-2 overflow-x-auto rounded-lg bg-gray-900 p-3 text-xs whitespace-pre-wrap text-gray-100">
                  {stacksById[error.id] ?? 'Cargando...'}
                </pre>
              )}

              {error.id in diagnosisById && (
                <div className="mt-2 rounded-lg bg-brand-50 p-3 text-xs whitespace-pre-wrap text-brand-900">
                  {diagnosisById[error.id] ?? 'La IA no pudo generar un diagnóstico para este error.'}
                </div>
              )}
            </li>
          ))}
        </ul>
      </main>
    </AdminShell>
  )
}
