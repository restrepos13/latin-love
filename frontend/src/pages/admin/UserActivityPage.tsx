import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AdminShell } from '../../components/admin/AdminShell'
import { Badge, Card, PageHeader, Stat } from '../../components/admin/ui'
import { api } from '../../lib/api'
import { useAuthStore } from '../../stores/authStore'
import type { AdminMatchSummary, UserActivityResponse, UserActivityTimelineItem } from '../../types'

const TYPE_ICON: Record<string, string> = {
  like_sent: '❤️',
  pass_sent: '👋',
  like_received: '💌',
  pass_received: '🚫',
  match: '💕',
  message_sent: '💬',
  report_made: '🚩',
  report_received: '⚠️',
  block_made: '⛔',
  block_received: '🙅',
  community_question: '📝',
  community_comment: '💭',
  community_like: '👍',
  audit_target: '🛡️',
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

function TimelineRow({ item }: { item: UserActivityTimelineItem }) {
  return (
    <div className="flex items-start gap-3 border-b border-gray-100 py-2.5 last:border-0">
      <span aria-hidden className="mt-0.5 shrink-0 text-lg">
        {TYPE_ICON[item.type] ?? '•'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-gray-800">{item.summary}</p>
        {item.metadata && Object.keys(item.metadata).length > 0 && (
          <p className="mt-0.5 truncate text-xs text-gray-400">{JSON.stringify(item.metadata)}</p>
        )}
      </div>
      <span className="shrink-0 text-xs text-gray-400">{formatDateTime(item.at)}</span>
    </div>
  )
}

const TYPE_FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'Todo' },
  { value: 'like_sent,pass_sent,like_received,pass_received', label: 'Swipes' },
  { value: 'match', label: 'Matches' },
  { value: 'message_sent', label: 'Mensajes' },
  { value: 'report_made,report_received', label: 'Reportes' },
  { value: 'block_made,block_received', label: 'Bloqueos' },
  { value: 'community_question,community_comment,community_like', label: 'Comunidad' },
  { value: 'audit_target', label: 'Acciones de staff' },
]

export function UserActivityPage() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<UserActivityResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [typeFilter, setTypeFilter] = useState('')
  const hasFullAccess = useAuthStore((state) => state.user?.role === 'DEV')
  const [matches, setMatches] = useState<AdminMatchSummary[] | null>(null)

  useEffect(() => {
    if (!id) return
    api
      .get<UserActivityResponse>(`/admin/users/${id}/activity`)
      .then((res) => setData(res.data))
      .catch(() => setError('No se pudo cargar la actividad de esta cuenta.'))
  }, [id])

  useEffect(() => {
    if (!id || !hasFullAccess) return
    api
      .get<AdminMatchSummary[]>(`/admin/users/${id}/matches`)
      .then((res) => setMatches(res.data))
      .catch(() => setMatches([]))
  }, [id, hasFullAccess])

  const activeTypes = typeFilter ? new Set(typeFilter.split(',')) : null
  const filteredTimeline = data?.timeline.filter((item) => !activeTypes || activeTypes.has(item.type)) ?? []

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-4xl px-5 py-7">
        <Link to="/admin/users" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver a Cuentas
        </Link>

        {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {!data && !error && <p className="mt-3 text-sm text-gray-500">Cargando...</p>}

        {data && (
          <>
            <PageHeader
              title={data.user.profile?.name || data.user.email}
              description={data.user.email}
              actions={
                <div className="flex flex-wrap gap-1.5">
                  {data.user.isNpc && <Badge tone="muted">Personaje</Badge>}
                  {data.user.suspendedAt && <Badge tone="muted">Suspendida</Badge>}
                  <Badge tone={data.user.emailVerified ? 'done' : 'pending'}>
                    {data.user.emailVerified ? 'Correo verificado' : 'Correo sin verificar'}
                  </Badge>
                </div>
              }
            />

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Likes dados" value={data.counts.likesSent} hint={`de ${data.counts.swipesSent} swipes`} />
              <Stat label="Likes recibidos" value={data.counts.likesReceived} hint={`de ${data.counts.swipesReceived} swipes`} />
              <Stat label="Matches" value={data.counts.matches} />
              <Stat label="Mensajes enviados" value={data.counts.messagesSent} />
              <Stat label="Reportes hechos" value={data.counts.reportsMade} tone={data.counts.reportsMade > 0 ? 'alert' : 'neutral'} />
              <Stat
                label="Reportes recibidos"
                value={data.counts.reportsReceived}
                tone={data.counts.reportsReceived > 0 ? 'alert' : 'neutral'}
              />
              <Stat label="Bloqueos hechos" value={data.counts.blocksMade} />
              <Stat label="Bloqueado por" value={data.counts.blocksReceived} tone={data.counts.blocksReceived > 0 ? 'alert' : 'neutral'} />
            </div>

            <Card
              className="mt-6"
              title="Línea de tiempo"
              description="Todo lo que hizo (o le hicieron), de más reciente a más antiguo."
              actions={
                <select
                  value={typeFilter}
                  onChange={(event) => setTypeFilter(event.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                >
                  {TYPE_FILTERS.map((filter) => (
                    <option key={filter.value} value={filter.value}>
                      {filter.label}
                    </option>
                  ))}
                </select>
              }
            >
              {filteredTimeline.length === 0 ? (
                <p className="py-4 text-center text-sm text-gray-400">Nada por acá todavía.</p>
              ) : (
                <div className="flex flex-col">
                  {filteredTimeline.map((item, index) => (
                    <TimelineRow key={index} item={item} />
                  ))}
                </div>
              )}
            </Card>

            {hasFullAccess && (
              <Card
                className="mt-6"
                title="Conversaciones"
                description="Acceso completo al historial de mensajes de cualquier match de esta cuenta."
              >
                {matches === null && <p className="py-4 text-center text-sm text-gray-400">Cargando...</p>}
                {matches?.length === 0 && (
                  <p className="py-4 text-center text-sm text-gray-400">Todavía no tiene ningún match.</p>
                )}
                {matches && matches.length > 0 && (
                  <ul className="divide-y divide-gray-100">
                    {matches.map((match) => (
                      <li key={match.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-gray-800">
                            {match.otherUser.name ?? 'Sin nombre'}
                            {match.otherUser.isNpc && <span className="ml-1.5 text-xs text-gray-400">(personaje)</span>}
                          </p>
                          <p className="text-xs text-gray-400">
                            {match.messageCount} mensaje{match.messageCount === 1 ? '' : 's'} ·{' '}
                            {new Date(match.createdAt).toLocaleDateString()}
                            {match.unmatchedAt && ' · deshecho'}
                          </p>
                        </div>
                        <Link
                          to={`/admin/matches/${match.id}`}
                          className="shrink-0 text-xs font-semibold text-brand-600 hover:text-brand-700"
                        >
                          Ver conversación
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
          </>
        )}
      </main>
    </AdminShell>
  )
}
