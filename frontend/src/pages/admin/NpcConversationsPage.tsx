import { useEffect, useState } from 'react'
import { AdminShell } from '../../components/admin/AdminShell'
import { Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { NpcConversationPanel, type NpcConversation } from '../../components/admin/NpcConversationPanel'
import { api } from '../../lib/api'
import type { NpcConversationListEntry, NpcSummary } from '../../types'

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

export function NpcConversationsPage() {
  const [npcs, setNpcs] = useState<NpcSummary[] | null>(null)
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(null)
  const [people, setPeople] = useState<NpcConversationListEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<Record<string, NpcConversation[] | 'loading' | 'error'>>({})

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
}
