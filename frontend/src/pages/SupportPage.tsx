import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminShell } from '../components/admin/AdminShell'
import { api } from '../lib/api'
import type { SupportThreadDetail, SupportThreadStatus, SupportThreadSummary } from '../types'

const TABS: { label: string; value: SupportThreadStatus | 'ALL' }[] = [
  { label: 'Abiertos', value: 'OPEN' },
  { label: 'Resueltos', value: 'RESOLVED' },
  { label: 'Todos', value: 'ALL' },
]

export function SupportPage() {
  const [tab, setTab] = useState<SupportThreadStatus | 'ALL'>('OPEN')
  const [threads, setThreads] = useState<SupportThreadSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<SupportThreadDetail | null>(null)
  const [reply, setReply] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function load() {
    setIsLoading(true)
    setError(null)
    api
      .get<SupportThreadSummary[]>('/admin/support/threads', { params: { status: tab } })
      .then((res) => setThreads(res.data))
      .catch(() => setError('No se pudieron cargar las conversaciones.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [tab])

  function openThread(id: string) {
    setSelectedId(id)
    api
      .get<SupportThreadDetail>(`/admin/support/threads/${id}`)
      .then((res) => setDetail(res.data))
      .catch(() => setError('No se pudo abrir esta conversación.'))
  }

  async function sendReply() {
    if (!selectedId || !reply.trim()) return
    setIsSending(true)
    setError(null)
    try {
      await api.post(`/admin/support/threads/${selectedId}/reply`, { body: reply.trim() })
      setReply('')
      openThread(selectedId)
      load()
    } catch {
      setError('No se pudo enviar la respuesta.')
    } finally {
      setIsSending(false)
    }
  }

  async function setStatus(status: SupportThreadStatus) {
    if (!selectedId) return
    setError(null)
    try {
      await api.post(`/admin/support/threads/${selectedId}/status`, { status })
      openThread(selectedId)
      load()
    } catch {
      setError('No se pudo actualizar el estado de la conversación.')
    }
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <div className="mt-1 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-brand-600">Modo de asistencia</h1>
          <button type="button" onClick={load} className="text-sm font-semibold text-brand-600 hover:text-brand-700">
            Actualizar
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Mensajes que la gente manda desde "Pedir asistencia" en Seguridad y verificación.
        </p>

        <div className="mt-4 flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                setTab(t.value)
                setSelectedId(null)
                setDetail(null)
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                tab === t.value ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 shadow-sm hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[280px_1fr]">
          <div className="rounded-xl bg-white shadow-sm">
            {isLoading && <p className="p-4 text-sm text-gray-500">Cargando...</p>}
            {!isLoading && threads.length === 0 && <p className="p-4 text-sm text-gray-500">Nada por acá.</p>}
            <ul className="divide-y divide-gray-100">
              {threads.map((thread) => (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => openThread(thread.id)}
                    className={`block w-full px-4 py-3 text-left hover:bg-brand-50 ${
                      selectedId === thread.id ? 'bg-brand-50' : ''
                    }`}
                  >
                    <p className="truncate text-sm font-semibold text-gray-800">{thread.userName}</p>
                    {thread.lastMessage && (
                      <p className="truncate text-xs text-gray-500">
                        {thread.lastMessage.fromUser ? '' : 'Tú: '}
                        {thread.lastMessage.body}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-gray-400">{new Date(thread.updatedAt).toLocaleString()}</p>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-white p-4 shadow-sm">
            {!detail ? (
              <p className="text-sm text-gray-400">Selecciona una conversación de la lista.</p>
            ) : (
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <div>
                    <p className="font-semibold text-gray-900">{detail.userName}</p>
                    <p className="text-xs text-gray-400">{detail.userEmail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatus(detail.status === 'OPEN' ? 'RESOLVED' : 'OPEN')}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    {detail.status === 'OPEN' ? 'Marcar resuelto' : 'Reabrir'}
                  </button>
                </div>

                <div className="mt-3 flex max-h-96 flex-1 flex-col gap-2 overflow-y-auto">
                  {detail.messages.map((message) => (
                    <div key={message.id} className={`flex ${message.fromUser ? 'justify-start' : 'justify-end'}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                          message.fromUser ? 'bg-gray-100 text-gray-800' : 'bg-brand-600 text-white'
                        }`}
                      >
                        {message.body}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex gap-2 border-t border-gray-100 pt-3">
                  <input
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void sendReply()
                    }}
                    placeholder="Responder..."
                    className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void sendReply()}
                    disabled={isSending || !reply.trim()}
                    className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    Enviar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </AdminShell>
  )
}
