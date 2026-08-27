import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import type { ErrorLogEntry, ErrorLogSummary } from '../../types'

export function ErrorLogSection() {
  const [errors, setErrors] = useState<ErrorLogSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  // El stack de cada error puede pesar varios KB — se pide solo al abrir el
  // detalle de uno puntual (GET /admin/errors/:id), no junto con la lista.
  const [stacksById, setStacksById] = useState<Record<string, string | null>>({})

  function load() {
    setIsLoading(true)
    api
      .get<ErrorLogSummary[]>('/admin/errors')
      .then((res) => setErrors(res.data))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  async function toggleDetail(id: string) {
    if (expandedId === id) {
      setExpandedId(null)
      return
    }
    setExpandedId(id)
    if (!(id in stacksById)) {
      const { data } = await api.get<ErrorLogEntry>(`/admin/errors/${id}`)
      setStacksById((current) => ({ ...current, [id]: data.stack }))
    }
  }

  async function dismiss(id: string) {
    await api.delete(`/admin/errors/${id}`)
    setErrors((current) => current.filter((error) => error.id !== id))
  }

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-800">Errores recientes</h2>
        <button
          type="button"
          onClick={load}
          className="text-sm font-semibold text-brand-600 hover:text-brand-700"
        >
          Actualizar
        </button>
      </div>
      <p className="mt-1 text-sm text-gray-500">
        Errores inesperados (500) capturados automáticamente en el servidor. Nunca incluyen el cuerpo
        del request (podría traer contraseñas u otros datos sensibles), solo lo necesario para
        ubicarlos y reproducirlos.
      </p>

      {isLoading && <p className="mt-2 text-gray-500">Cargando...</p>}
      {!isLoading && errors.length === 0 && (
        <p className="mt-2 text-gray-500">Sin errores registrados. 🎉</p>
      )}

      <ul className="mt-3 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
        {errors.map((error) => (
          <li key={error.id} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-800">{error.message}</p>
                <p className="mt-0.5 text-xs text-gray-400">
                  {error.method ?? '—'} {error.path ?? ''} · {new Date(error.createdAt).toLocaleString()}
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

            <button
              type="button"
              onClick={() => toggleDetail(error.id)}
              className="mt-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              {expandedId === error.id ? 'Ocultar detalle' : 'Ver detalle'}
            </button>
            {expandedId === error.id && (
              <pre className="mt-2 overflow-x-auto rounded-lg bg-gray-900 p-3 text-xs whitespace-pre-wrap text-gray-100">
                {stacksById[error.id] ?? 'Cargando...'}
              </pre>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
