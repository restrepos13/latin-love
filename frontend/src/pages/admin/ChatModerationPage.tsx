import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AdminShell } from '../../components/admin/AdminShell'
import { PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'
import type { AdminMatchDetail, AdminMatchMessage } from '../../types'

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

export function ChatModerationPage() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<AdminMatchDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    api
      .get<AdminMatchDetail>(`/admin/matches/${id}/messages`)
      .then((res) => setData(res.data))
      .catch(() => setError('No se pudo cargar esta conversación.'))
  }, [id])

  async function deleteMessage(message: AdminMatchMessage) {
    if (!window.confirm('¿Borrar este mensaje para siempre? No se puede deshacer.')) return
    setDeletingId(message.id)
    setError(null)
    try {
      await api.delete(`/admin/messages/${message.id}`)
      setData((current) =>
        current ? { ...current, messages: current.messages.filter((m) => m.id !== message.id) } : current
      )
    } catch {
      setError('No se pudo borrar el mensaje.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-2xl px-5 py-7">
        <Link to="/admin/users" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver a Cuentas
        </Link>

        {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {!data && !error && <p className="mt-3 text-sm text-gray-500">Cargando...</p>}

        {data && (
          <>
            <PageHeader
              title={`${data.userA.name ?? 'Sin nombre'} ↔ ${data.userB.name ?? 'Sin nombre'}`}
              description="Acceso completo — cada apertura de esta conversación queda registrada en el log de auditoría."
            />

            <div className="mt-6 flex flex-col gap-2 rounded-xl bg-gray-50 p-3">
              {data.messages.length === 0 && (
                <p className="p-4 text-center text-sm text-gray-400">Sin mensajes en este match.</p>
              )}
              {data.messages.map((message) => {
                const fromA = message.senderId === data.userA.id
                return (
                  <div key={message.id} className={`flex ${fromA ? 'justify-start' : 'justify-end'}`}>
                    <div className={`group max-w-[80%] ${fromA ? '' : 'text-right'}`}>
                      <div
                        className={`rounded-xl px-3 py-2 text-sm ${
                          fromA ? 'bg-white text-gray-800 shadow-sm' : 'bg-brand-500 text-white'
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{message.body}</p>
                        {message.translatedBody && (
                          <p className={`mt-1 border-t pt-1 text-xs italic ${fromA ? 'border-gray-200 text-gray-500' : 'border-white/30 text-white/80'}`}>
                            {message.translatedBody}
                          </p>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-gray-400" style={fromA ? {} : { justifyContent: 'flex-end' }}>
                        <span>{formatDateTime(message.createdAt)}</span>
                        <button
                          type="button"
                          onClick={() => deleteMessage(message)}
                          disabled={deletingId === message.id}
                          className="font-semibold text-gray-400 opacity-0 hover:text-red-600 group-hover:opacity-100 disabled:opacity-50"
                        >
                          Borrar
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </main>
    </AdminShell>
  )
}
