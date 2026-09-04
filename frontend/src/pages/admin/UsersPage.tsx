import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { Link } from 'react-router-dom'
import { AdminShell } from '../../components/admin/AdminShell'
import { Badge, Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'

interface AdminUser {
  id: string
  email: string
  role: 'USER' | 'ADMIN' | 'DEV'
  emailVerified: boolean
  phone: string | null
  suspendedAt: string | null
  createdAt: string
  isNpc: boolean
  profile: { name: string; country: string | null; city: string | null } | null
}

interface NpcConversationMessage {
  id: string
  fromNpc: boolean
  body: string
  translatedBody: string | null
  createdAt: string
}

interface NpcConversation {
  npcName: string
  trust: number
  interest: number
  comfort: number
  summary: string | null
  keyFacts: string[]
  promises: string[]
  lastSummaryFailed: boolean
  phoneSharedAt: string | null
  updatedAt: string
  messages: NpcConversationMessage[]
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  return new Date(value).toLocaleDateString()
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

function LevelBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-gray-600">{label}</span>
        <span className="font-bold text-gray-800">{value}</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

function NpcConversationPanel({ state }: { state: NpcConversation[] | 'loading' | 'error' }) {
  if (state === 'loading') {
    return <p className="mt-3 border-t border-gray-100 pt-3 text-sm text-gray-500">Cargando conversación...</p>
  }
  if (state === 'error') {
    return (
      <p className="mt-3 border-t border-gray-100 pt-3 text-sm text-red-600">
        No se pudo cargar la conversación con el bot.
      </p>
    )
  }
  if (state.length === 0) {
    return (
      <p className="mt-3 border-t border-gray-100 pt-3 text-sm text-gray-500">
        Todavía no tiene conversación con el personaje destacado.
      </p>
    )
  }

  return (
    <div className="mt-3 flex flex-col gap-4 border-t border-gray-100 pt-3">
      {state.map((conversation, index) => (
        <div key={index}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-gray-900">Con {conversation.npcName}</p>
            <div className="flex flex-wrap gap-1.5">
              {conversation.lastSummaryFailed && (
                <Badge tone="pending">⚠️ El último resumen de la IA falló</Badge>
              )}
              {conversation.phoneSharedAt && (
                <Badge tone="done">Número compartido {formatDate(conversation.phoneSharedAt)}</Badge>
              )}
            </div>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-3">
            <LevelBar label="Confianza" value={conversation.trust} />
            <LevelBar label="Interés" value={conversation.interest} />
            <LevelBar label="Cercanía" value={conversation.comfort} />
          </div>

          {conversation.summary && (
            <p className="mt-2 rounded-lg bg-gray-50 p-2.5 text-xs text-gray-700">{conversation.summary}</p>
          )}

          {(conversation.keyFacts.length > 0 || conversation.promises.length > 0) && (
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {conversation.keyFacts.length > 0 && (
                <div>
                  <p className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                    Datos que recuerda
                  </p>
                  <ul className="mt-1 list-disc pl-4 text-xs text-gray-600">
                    {conversation.keyFacts.map((fact, i) => (
                      <li key={i}>{fact}</li>
                    ))}
                  </ul>
                </div>
              )}
              {conversation.promises.length > 0 && (
                <div>
                  <p className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                    Promesas pendientes
                  </p>
                  <ul className="mt-1 list-disc pl-4 text-xs text-gray-600">
                    {conversation.promises.map((promise, i) => (
                      <li key={i}>{promise}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="mt-3 max-h-72 overflow-y-auto rounded-lg bg-gray-50 p-2">
            {conversation.messages.length === 0 ? (
              <p className="p-2 text-xs text-gray-400">Sin mensajes todavía.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {conversation.messages.map((message) => (
                  <div key={message.id} className={`flex ${message.fromNpc ? 'justify-start' : 'justify-end'}`}>
                    <div
                      className={`max-w-[80%] rounded-xl px-3 py-1.5 text-xs ${
                        message.fromNpc ? 'bg-white text-gray-800 shadow-sm' : 'bg-brand-500 text-white'
                      }`}
                    >
                      <p>{message.body}</p>
                      <p className={`mt-0.5 text-[10px] ${message.fromNpc ? 'text-gray-400' : 'text-white/70'}`}>
                        {formatDateTime(message.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export function UsersPage() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<AdminUser[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Record<string, NpcConversation[] | 'loading' | 'error'>>({})

  async function toggleConversation(userId: string) {
    if (expandedId === userId) {
      setExpandedId(null)
      return
    }
    setExpandedId(userId)
    if (conversations[userId]) return

    setConversations((current) => ({ ...current, [userId]: 'loading' }))
    try {
      const { data } = await api.get<NpcConversation[]>(`/admin/users/${userId}/npc-conversations`)
      setConversations((current) => ({ ...current, [userId]: data }))
    } catch {
      setConversations((current) => ({ ...current, [userId]: 'error' }))
    }
  }

  async function search(event: FormEvent) {
    event.preventDefault()
    const q = query.trim()
    if (q.length < 2 || isSearching) return

    setIsSearching(true)
    setError(null)
    setNotice(null)
    try {
      const { data } = await api.get<{ users: AdminUser[]; hasMore: boolean }>('/admin/users', {
        params: { q },
      })
      setResults(data.users)
      setHasMore(data.hasMore)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo buscar.')
    } finally {
      setIsSearching(false)
    }
  }

  // Cada acción actualiza la fila en memoria en vez de repetir la búsqueda:
  // así el resultado no se reordena bajo el cursor justo después de actuar.
  async function act(user: AdminUser, action: string, patch: Partial<AdminUser>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return

    setBusyId(user.id)
    setError(null)
    setNotice(null)
    try {
      await api.post(`/admin/users/${user.id}/${action}`)
      setResults((current) =>
        current?.map((row) => (row.id === user.id ? { ...row, ...patch } : row)) ?? null,
      )
      setNotice(`Listo: ${user.email}`)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo completar la acción.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-4xl px-5 py-7">
        <PageHeader
          title="Cuentas"
          description="Busca a alguien por su correo o su nombre para revisar el estado de su cuenta y resolver un problema sin tocar la base de datos."
        />

        <form onSubmit={search} className="mt-6 flex flex-wrap gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Correo o nombre..."
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={query.trim().length < 2 || isSearching}
            className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {isSearching ? 'Buscando...' : 'Buscar'}
          </button>
        </form>

        {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {notice && (
          <p className="mt-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{notice}</p>
        )}

        <div className="mt-4 flex flex-col gap-3">
          {results === null && (
            <Card>
              <EmptyState
                icon="🔎"
                title="Busca una cuenta"
                hint="Escribe al menos dos caracteres del correo o del nombre."
              />
            </Card>
          )}

          {results?.length === 0 && (
            <Card>
              <EmptyState icon="🫥" title="Ninguna cuenta coincide" hint="Revisa cómo está escrito." />
            </Card>
          )}

          {hasMore && (
            <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">
              Hay más de {results?.length} resultados — solo se muestran los primeros {results?.length}.
              Afina la búsqueda para encontrar la cuenta exacta.
            </p>
          )}

          {results?.map((user) => {
            const isBusy = busyId === user.id
            const isSuspended = Boolean(user.suspendedAt)
            return (
              <Card key={user.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-gray-900">
                      {user.profile?.name || user.email}
                    </p>
                    <p className="truncate text-sm text-gray-500">{user.email}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {user.isNpc && <Badge tone="muted">Personaje</Badge>}
                    {isSuspended && <Badge tone="muted">Suspendida</Badge>}
                    <Badge tone={user.emailVerified ? 'done' : 'pending'}>
                      {user.emailVerified ? 'Correo verificado' : 'Correo sin verificar'}
                    </Badge>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-gray-100 pt-3 sm:grid-cols-4">
                  <div>
                    <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                      Teléfono
                    </dt>
                    <dd className="mt-0.5 text-sm text-gray-700">{user.phone ?? 'Sin verificar'}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                      Ubicación
                    </dt>
                    <dd className="mt-0.5 truncate text-sm text-gray-700">
                      {[user.profile?.city, user.profile?.country].filter(Boolean).join(', ') || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                      Registro
                    </dt>
                    <dd className="mt-0.5 text-sm text-gray-700">{formatDate(user.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                      Suspendida
                    </dt>
                    <dd className="mt-0.5 text-sm text-gray-700">{formatDate(user.suspendedAt)}</dd>
                  </div>
                </dl>

                <div className="mt-3 flex flex-wrap gap-3 border-t border-gray-100 pt-3">
                  {!user.emailVerified && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void act(user, 'verify-email', { emailVerified: true })}
                      className="text-sm font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
                    >
                      Verificar correo a mano
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void act(
                        user,
                        'force-logout',
                        {},
                        `¿Cerrar la sesión de ${user.email} en todos sus dispositivos?`,
                      )
                    }
                    className="text-sm font-semibold text-gray-600 hover:text-gray-800 disabled:opacity-50"
                  >
                    Cerrar sesión en todos lados
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void act(
                        user,
                        isSuspended ? 'unsuspend' : 'suspend',
                        { suspendedAt: isSuspended ? null : new Date().toISOString() },
                        isSuspended
                          ? undefined
                          : `¿Suspender a ${user.email}? No podrá volver a iniciar sesión.`,
                      )
                    }
                    className={`text-sm font-semibold disabled:opacity-50 ${
                      isSuspended
                        ? 'text-emerald-600 hover:text-emerald-700'
                        : 'text-red-600 hover:text-red-700'
                    }`}
                  >
                    {isSuspended ? 'Reactivar cuenta' : 'Suspender cuenta'}
                  </button>
                  {!user.isNpc && (
                    <button
                      type="button"
                      onClick={() => void toggleConversation(user.id)}
                      className="text-sm font-semibold text-gray-600 hover:text-gray-800"
                    >
                      {expandedId === user.id ? 'Ocultar conversación con el bot' : 'Ver conversación con el bot'}
                    </button>
                  )}
                  <Link
                    to={`/admin/users/${user.id}/activity`}
                    className="text-sm font-semibold text-gray-600 hover:text-gray-800"
                  >
                    Ver ficha de actividad →
                  </Link>
                </div>

                {expandedId === user.id && <NpcConversationPanel state={conversations[user.id] ?? 'loading'} />}
              </Card>
            )
          })}
        </div>
      </main>
    </AdminShell>
  )
}
