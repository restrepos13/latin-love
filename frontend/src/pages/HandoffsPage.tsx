import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminShell } from '../components/admin/AdminShell'
import { api } from '../lib/api'
import { LANGUAGES } from '../lib/languages'
import type { HandoffDetail, HandoffStatus, HandoffSummary } from '../types'

const TABS: { label: string; value: HandoffStatus | 'ALL' }[] = [
  { label: 'Pendientes', value: 'PENDING' },
  { label: 'Enviados', value: 'SENT' },
  { label: 'Fallidos', value: 'FAILED' },
  { label: 'Todos', value: 'ALL' },
]

const STATUS_BADGE: Record<HandoffStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-700',
  SENDING: 'bg-blue-100 text-blue-700',
  SENT: 'bg-green-100 text-green-700',
  FAILED: 'bg-red-100 text-red-700',
}

const STATUS_LABEL: Record<HandoffStatus, string> = {
  PENDING: 'Pendiente',
  SENDING: 'Enviando',
  SENT: 'Enviado',
  FAILED: 'Fallido',
}

function languageLabel(code: string | null): string {
  if (!code) return '—'
  const language = LANGUAGES.find((l) => l.code === code)
  return language ? `${language.flag} ${language.spanishName}` : code
}

export function HandoffsPage() {
  const [tab, setTab] = useState<HandoffStatus | 'ALL'>('ALL')
  const [handoffs, setHandoffs] = useState<HandoffSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [detailsById, setDetailsById] = useState<Record<string, HandoffDetail>>({})
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [testResultById, setTestResultById] = useState<Record<string, { ok: boolean; message: string }>>({})

  function load() {
    setIsLoading(true)
    setError(null)
    api
      .get<HandoffSummary[]>('/admin/handoffs', { params: { status: tab } })
      .then((res) => setHandoffs(res.data))
      .catch(() => setError('No se pudieron cargar los traspasos.'))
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
    if (!(id in detailsById)) {
      try {
        const { data } = await api.get<HandoffDetail>(`/admin/handoffs/${id}`)
        setDetailsById((current) => ({ ...current, [id]: data }))
      } catch {
        setError('No se pudo cargar el detalle de este traspaso.')
        setExpandedId(null)
      }
    }
  }

  // A pedido del equipo de Sara, para probar la conexión sin esperar a que
  // un personaje comparta su número de verdad — manda el mismo contrato,
  // marcado "test": true, al webhook ya configurado. No toca el status/
  // attempts/sentAt de la fila real (ver comentario en el endpoint).
  async function sendTest(id: string) {
    setTestingId(id)
    setTestResultById((current) => {
      const { [id]: _removed, ...rest } = current
      return rest
    })
    try {
      const { data } = await api.post<{ ok: true; conversationCode: string | null }>(
        `/admin/handoffs/${id}/send-test`,
      )
      setTestResultById((current) => ({
        ...current,
        [id]: {
          ok: true,
          message: data.conversationCode
            ? `Sara respondió OK — conversationCode: ${data.conversationCode}`
            : 'Sara respondió OK (sin conversationCode en el body).',
        },
      }))
    } catch (err) {
      const message =
        (err as { response?: { data?: { message?: string } } }).response?.data?.message ??
        'No se pudo enviar la prueba.'
      setTestResultById((current) => ({ ...current, [id]: { ok: false, message } }))
    } finally {
      setTestingId(null)
    }
  }

  async function retry(id: string) {
    setRetryingId(id)
    setError(null)
    try {
      await api.post(`/admin/handoffs/${id}/retry`)
      setHandoffs((current) =>
        current
          .map((h) => (h.id === id ? { ...h, status: 'PENDING' as const, attempts: 0, error: null } : h))
          .filter((h) => tab === 'ALL' || h.status === tab),
      )
    } catch {
      setError('No se pudo reintentar este traspaso.')
    } finally {
      setRetryingId(null)
    }
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <div className="mt-1 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-brand-600">Traspasos</h1>
          <button type="button" onClick={load} className="text-sm font-semibold text-brand-600 hover:text-brand-700">
            Actualizar
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Cada vez que un personaje comparte su número, el contexto de esa conversación se manda a
          la URL configurada en Configuración → "URL de traspaso de conversaciones". Mientras esa
          URL esté vacía, todo queda en Pendientes sin perderse — se manda solo se configure.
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

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {isLoading && <p className="mt-4 text-gray-500">Cargando...</p>}
        {!isLoading && !error && handoffs.length === 0 && <p className="mt-4 text-gray-500">Nada por acá todavía.</p>}

        <ul className="mt-3 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
          {handoffs.map((handoff) => {
            const detail = detailsById[handoff.id]
            return (
              <li key={handoff.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-gray-800">
                        {handoff.npcName ?? 'Personaje'} → {handoff.realUserName ?? 'Usuario'}
                      </p>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[handoff.status]}`}>
                        {STATUS_LABEL[handoff.status]}
                      </span>
                      {handoff.attempts > 0 && (
                        <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-500">
                          {handoff.attempts} intento{handoff.attempts === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-400">
                      {new Date(handoff.createdAt).toLocaleString()}
                      {handoff.sentAt && ` · enviado ${new Date(handoff.sentAt).toLocaleString()}`}
                    </p>
                    {handoff.error && <p className="mt-1 text-xs text-red-500">{handoff.error}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {handoff.status === 'FAILED' && (
                      <button
                        type="button"
                        onClick={() => retry(handoff.id)}
                        disabled={retryingId === handoff.id}
                        className="text-xs font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
                      >
                        {retryingId === handoff.id ? 'Reintentando...' : 'Reintentar'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => sendTest(handoff.id)}
                      disabled={testingId === handoff.id}
                      className="text-xs font-semibold text-gray-500 hover:text-gray-700 disabled:opacity-50"
                    >
                      {testingId === handoff.id ? 'Enviando prueba...' : 'Enviar prueba'}
                    </button>
                  </div>
                </div>

                {testResultById[handoff.id] && (
                  <p
                    className={`mt-2 text-xs ${
                      testResultById[handoff.id].ok ? 'text-green-700' : 'text-red-600'
                    }`}
                  >
                    {testResultById[handoff.id].message}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => toggleDetail(handoff.id)}
                  className="mt-2 text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  {expandedId === handoff.id ? 'Ocultar detalle' : 'Ver contexto exportado'}
                </button>

                {expandedId === handoff.id && (
                  <div className="mt-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                    {!detail ? (
                      'Cargando...'
                    ) : (
                      <div className="flex flex-col gap-2">
                        <p>
                          <span className="font-semibold">Ubicación / idioma:</span>{' '}
                          {[detail.payload.realUser.city, detail.payload.realUser.country].filter(Boolean).join(', ') || '—'}
                          {' · '}
                          {languageLabel(detail.payload.realUser.primaryLanguage)}
                        </p>
                        <p>
                          <span className="font-semibold">Confianza / interés / cercanía:</span> {detail.payload.trust} /{' '}
                          {detail.payload.interest} / {detail.payload.comfort}
                        </p>
                        <p>
                          <span className="font-semibold">Número compartido:</span> {detail.payload.contactPhoneShared ?? '—'}
                        </p>
                        {detail.payload.summary && (
                          <p>
                            <span className="font-semibold">Resumen:</span> {detail.payload.summary}
                          </p>
                        )}
                        {detail.payload.keyFacts.length > 0 && (
                          <p>
                            <span className="font-semibold">Datos clave:</span> {detail.payload.keyFacts.join('; ')}
                          </p>
                        )}
                        {detail.payload.promises.length > 0 && (
                          <p>
                            <span className="font-semibold">Promesas pendientes:</span> {detail.payload.promises.join('; ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </main>
    </AdminShell>
  )
}
