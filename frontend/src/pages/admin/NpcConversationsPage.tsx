import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { AdminShell } from '../../components/admin/AdminShell'
import { Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { NpcConversationPanel, type NpcConversation } from '../../components/admin/NpcConversationPanel'
import { api } from '../../lib/api'
import { useAuthStore } from '../../stores/authStore'
import type { NpcConversationListEntry, NpcPendingMatchEntry, NpcSummary } from '../../types'

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

export function NpcConversationsPage() {
  const isDev = useAuthStore((state) => state.user?.role === 'DEV')
  const [npcs, setNpcs] = useState<NpcSummary[] | null>(null)
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(null)
  const [people, setPeople] = useState<NpcConversationListEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Record<string, NpcConversation[] | 'loading' | 'error'>>({})

  // Solo DEV — quién ya le dio like al personaje y está esperando el delay
  // aleatorio (hasta 3h) antes de que el match se resuelva solo. Ni la lista
  // ni el botón de adelantar existen para ADMIN, ni siquiera se piden.
  const [pendingMatches, setPendingMatches] = useState<NpcPendingMatchEntry[] | null>(null)
  const [pendingError, setPendingError] = useState<string | null>(null)
  const [expeditingId, setExpeditingId] = useState<string | null>(null)
  const [expediteNotice, setExpediteNotice] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<NpcSummary[]>('/admin/npcs')
      .then((res) => {
        const featured = res.data.filter((npc) => npc.matchBehavior === 'FEATURED_MATCH')
        setNpcs(featured)
        setSelectedNpcId(featured[0]?.id ?? null)
      })
      .catch(() => setError('No se pudieron cargar los personajes.'))
  }, [])

  useEffect(() => {
    if (!selectedNpcId) return
    setPeople(null)
    api
      .get<NpcConversationListEntry[]>(`/admin/npcs/${selectedNpcId}/conversation-list`)
      .then((res) => setPeople(res.data))
      .catch(() => setError('No se pudo cargar la lista de conversaciones.'))
  }, [selectedNpcId])

  function loadPendingMatches() {
    if (!selectedNpcId) return
    setPendingMatches(null)
    setPendingError(null)
    api
      .get<NpcPendingMatchEntry[]>(`/admin/npcs/${selectedNpcId}/pending-matches`)
      .then((res) => setPendingMatches(res.data))
      .catch(() => setPendingError('No se pudo cargar la lista de matches pendientes.'))
  }

  useEffect(() => {
    if (!isDev) return
    loadPendingMatches()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDev, selectedNpcId])

  async function expediteMatch(entry: NpcPendingMatchEntry) {
    setExpeditingId(entry.queueId)
    setExpediteNotice(null)
    try {
      await api.post(`/admin/npc-swipe-queue/${entry.queueId}/expedite`)
      setPendingMatches((current) => current?.filter((row) => row.queueId !== entry.queueId) ?? current)
      setExpediteNotice(
        `Adelantado — el match con ${entry.name ?? entry.email} debería resolverse en los próximos segundos.`
      )
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setExpediteNotice(message ?? 'No se pudo adelantar el match.')
    } finally {
      setExpeditingId(null)
    }
  }

  const selectedNpc = npcs?.find((npc) => npc.id === selectedNpcId) ?? null

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-3xl px-5 py-7">
        <PageHeader
          title="Conversaciones con personajes"
          description="Personas reales que han hablado con el personaje destacado, más recientes primero."
          actions={
            npcs && npcs.length > 1 ? (
              <select
                value={selectedNpcId ?? ''}
                onChange={(event) => setSelectedNpcId(event.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
              >
                {npcs.map((npc) => (
                  <option key={npc.id} value={npc.id}>
                    {npc.name ?? npc.email}
                  </option>
                ))}
              </select>
            ) : undefined
          }
        />

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        {npcs && npcs.length === 0 && (
          <div className="mt-6">
            <EmptyState icon="💗" title="No hay ningún personaje destacado todavía" />
          </div>
        )}

        {selectedNpc && (
          <p className="mt-4 text-sm text-gray-500">
            Mostrando a quién le ha hablado <span className="font-semibold text-gray-700">{selectedNpc.name ?? selectedNpc.email}</span>.
          </p>
        )}

        {isDev && selectedNpcId && (
          <Card
            className="mt-4"
            title="Matches pendientes"
            description="Ya le dieron like, todavía esperando el delay aleatorio (hasta 3h) antes de que el match se resuelva solo."
          >
            {pendingError && <p className="mb-2 text-sm text-red-600">{pendingError}</p>}
            {expediteNotice && <p className="mb-2 text-sm text-emerald-600">{expediteNotice}</p>}
            {!pendingMatches && !pendingError && <p className="text-sm text-gray-400">Cargando...</p>}
            {pendingMatches && pendingMatches.length === 0 && (
              <p className="text-sm text-gray-400">Nadie esperando en la cola ahora mismo.</p>
            )}
            {pendingMatches && pendingMatches.length > 0 && (
              <ul className="flex flex-col divide-y divide-gray-100">
                {pendingMatches.map((entry) => (
                  <li key={entry.queueId} className="flex items-center gap-3 py-2.5">
                    {entry.photoUrl ? (
                      <img src={entry.photoUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-400">
                        🧑
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-800">{entry.name ?? entry.email}</p>
                      <p className="text-xs text-gray-400">Vence: {formatDateTime(entry.dueAt)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void expediteMatch(entry)}
                      disabled={expeditingId === entry.queueId}
                      className="shrink-0 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                      {expeditingId === entry.queueId ? 'Adelantando...' : 'Adelantar match ⚡'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {!people && !error && npcs && npcs.length > 0 && <p className="mt-4 text-sm text-gray-500">Cargando...</p>}

        {people && people.length === 0 && (
          <div className="mt-6">
            <EmptyState icon="💬" title="Todavía nadie le ha escrito" />
          </div>
        )}

        <div className="mt-4 flex flex-col gap-3">
          {people?.map((person) => (
            <Card key={person.userId}>
              <div className="flex items-center gap-3">
                {person.photoUrl ? (
                  <img
                    src={person.photoUrl}
                    alt=""
                    className="h-14 w-14 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gray-100 text-lg text-gray-400">
                    🧑
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-gray-900">{person.name ?? 'Sin nombre'}</p>
                  <p className="text-xs text-gray-400">
                    Confianza {person.trust} · última actividad {formatDateTime(person.updatedAt)}
                    {person.phoneSharedAt && ' · número compartido'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleConversation(person.userId)}
                  className="shrink-0 text-sm font-semibold text-brand-600 hover:text-brand-700"
                >
                  {expandedId === person.userId ? 'Ocultar conversación' : 'Mostrar conversación'}
                </button>
              </div>

              {expandedId === person.userId && (
                <NpcConversationPanel state={conversations[person.userId] ?? 'loading'} />
              )}
            </Card>
          ))}
        </div>
      </main>
    </AdminShell>
  )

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
}
