import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminShell } from '../../components/admin/AdminShell'
import { NpcMetricsPanel } from '../../components/admin/NpcMetricsPanel'
import { Badge, Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'
import { useAuthStore } from '../../stores/authStore'
import type { NpcMetrics, NpcSummary } from '../../types'

function formatDate(value: string | null): string {
  if (!value) return 'Nunca'
  return new Date(value).toLocaleDateString()
}

export function NpcsPage() {
  const user = useAuthStore((state) => state.user)
  const canEdit = user?.role === 'DEV'

  const [npcs, setNpcs] = useState<NpcSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [metricsCache, setMetricsCache] = useState<Record<string, NpcMetrics>>({})

  function load() {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<NpcSummary[]>('/admin/npcs')
      .then((res) => setNpcs(res.data))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  const featured = npcs.filter((npc) => npc.matchBehavior === 'FEATURED_MATCH')
  const decorative = npcs.filter((npc) => npc.matchBehavior === 'DECORATIVE_REJECT')

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-4xl px-5 py-7">
        <PageHeader
          title="Personaje destacado"
          description="Es el único personaje con el que los usuarios hacen match y conversan de verdad."
          actions={
            canEdit && featured.length === 0 ? (
              <Link
                to="/admin/npcs/new"
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Crear personaje
              </Link>
            ) : undefined
          }
        />

        {loadError && (
          <p className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">
            No se pudieron cargar los personajes.
            <button type="button" onClick={load} className="shrink-0 font-semibold underline">
              Reintentar
            </button>
          </p>
        )}

        <div className="mt-6 flex flex-col gap-4">
          {isLoading && <p className="text-sm text-gray-500">Cargando personajes...</p>}

          {!isLoading && featured.length === 0 && (
            <Card>
              <EmptyState
                icon="💗"
                title="Todavía no hay un personaje destacado"
                hint="Sin él, ningún usuario llega a tener una conversación dentro de la app."
              />
            </Card>
          )}

          {featured.length > 1 && (
            <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Hay {featured.length} personajes destacados a la vez, así que cada usuario conversará
              con el que le toque, no siempre con el mismo. Si la idea es que todos hablen con la
              misma persona, deja solo uno activo.
            </p>
          )}

          {featured.map((npc) => (
            <Card
              key={npc.id}
              title={npc.name ?? npc.email}
              description={npc.archetype ?? undefined}
              actions={
                <div className="flex items-center gap-2">
                  <Badge tone={npc.active ? 'done' : 'muted'}>{npc.active ? 'Activo' : 'Inactivo'}</Badge>
                  {canEdit && (
                    <Link
                      to={`/admin/npcs/${npc.id}/edit`}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Editar
                    </Link>
                  )}
                </div>
              }
            >
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div>
                  <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                    Mensajes
                  </dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums text-gray-900">
                    {npc.messageCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                    Última actividad
                  </dt>
                  <dd className="mt-0.5 text-sm text-gray-700">{formatDate(npc.lastActiveAt)}</dd>
                </div>
                <div>
                  <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                    Creado
                  </dt>
                  <dd className="mt-0.5 text-sm text-gray-700">{formatDate(npc.createdAt)}</dd>
                </div>
              </dl>

              {canEdit && (
                <div className="mt-4 border-t border-gray-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId((current) => (current === npc.id ? null : npc.id))}
                    className="text-sm font-semibold text-brand-600 hover:text-brand-700"
                  >
                    {expandedId === npc.id ? 'Ocultar métricas' : 'Ver métricas'}
                  </button>
                  {expandedId === npc.id && (
                    <div className="mt-3">
                      <NpcMetricsPanel
                        npcId={npc.id}
                        cached={metricsCache[npc.id]}
                        onLoaded={(metrics) =>
                          setMetricsCache((current) => ({ ...current, [npc.id]: metrics }))
                        }
                      />
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}

          {canEdit && (
            <Card
              title="Perfiles de ambiente"
              description={`${decorative.length} en el pool — solo foto y biografía, aparecen en Descubrir y Explorar pero nunca hacen match.`}
              actions={
                <Link
                  to="/admin/decorative-bots"
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Gestionar
                </Link>
              }
            >
              {decorative.length === 0 ? (
                <p className="text-sm text-gray-500">
                  Sin perfiles de ambiente, un usuario nuevo se queda sin nadie a quien deslizar.
                </p>
              ) : (
                <p className="text-sm text-gray-500">
                  Suficientes para que Descubrir no se sienta vacío al empezar.
                </p>
              )}
            </Card>
          )}
        </div>
      </main>
    </AdminShell>
  )
}
