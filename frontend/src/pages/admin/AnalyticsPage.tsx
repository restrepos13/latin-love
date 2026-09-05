import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminShell } from '../../components/admin/AdminShell'
import { Card, PageHeader, Stat } from '../../components/admin/ui'
import { api } from '../../lib/api'
import { GENDER_LABELS, INTENTION_LABELS } from '../../lib/analyticsLabels'
import type { AnalyticsOverview, FunnelStage, FunnelStageUser, Gender } from '../../types'

// Con React.lazy en vez de un import normal: este componente carga
// ~130KB de datos geográficos (world-atlas + d3-geo) que no tiene sentido
// bajar en el bundle principal de la app — nadie fuera de este panel de
// analíticas necesita esos datos.
const WorldMapCard = lazy(() => import('../../components/admin/WorldMapCard').then((m) => ({ default: m.WorldMapCard })))

function formatPercent(rate: number | null): string {
  if (rate === null) return '—'
  return `${Math.round(rate * 100)}%`
}

// Lista rankeada con barra horizontal — para totales acumulados sin eje de
// tiempo (género, país), a diferencia de DailyBarChart que es por día.
// `onClick` es opcional: cuando se pasa (embudo de registro), cada fila se
// puede "rastrear" — ver quiénes son exactamente esas personas.
function RankedBarList({
  rows,
  emptyHint,
}: {
  rows: { label: string; value: number; hint?: string; onClick?: () => void; active?: boolean }[]
  emptyHint: string
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-gray-400">{emptyHint}</p>
  }
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <div className="flex flex-col gap-2.5">
      {rows.map((row) => (
        <div
          key={row.label}
          role={row.onClick ? 'button' : undefined}
          tabIndex={row.onClick ? 0 : undefined}
          onClick={row.onClick}
          onKeyDown={row.onClick ? (e) => e.key === 'Enter' && row.onClick?.() : undefined}
          className={row.onClick ? 'cursor-pointer rounded-md -m-1 p-1 hover:bg-gray-50' : undefined}
        >
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className={`font-medium ${row.active ? 'text-brand-700' : 'text-gray-700'}`}>
              {row.label}
              {row.onClick && <span className="ml-1 text-xs text-gray-400">→</span>}
            </span>
            <span className="tabular-nums text-gray-500">
              {row.value}
              {row.hint && <span className="text-gray-400"> · {row.hint}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className={`h-full rounded-full ${row.active ? 'bg-brand-700' : 'bg-brand-500'}`}
              style={{ width: `${Math.max((row.value / max) * 100, 3)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

function formatShortDate(isoDate: string): string {
  const [, month, day] = isoDate.split('-')
  const monthNames = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  return `${Number(day)} ${monthNames[Number(month) - 1]}`
}

// Mismo patrón que DailyCostChart en AiUsagePage.tsx — SVG a mano, sin
// librería, consistente con el resto del panel. `series` puede traer más de
// una barra por día (ej. likes/passes) apiladas una sobre otra. `data` ya
// viene sin huecos desde el backend (un valor por cada día del período, así
// sean 0) — por eso acá sí tiene sentido poner fechas en el eje: cada barra
// es un día real, no solo "el próximo día con algo".
function DailyBarChart({
  data,
  series,
  ariaLabel,
  hideTotal = false,
}: {
  data: { date: string; [key: string]: number | string }[]
  series: { key: string; className: string; label: string }[]
  ariaLabel: string
  hideTotal?: boolean
}) {
  if (data.length === 0) {
    return <p className="text-sm text-gray-400">Sin datos todavía en este período.</p>
  }

  const width = 600
  const height = 170
  const padding = 24
  const axisY = height - padding - 14 // deja espacio abajo para las fechas
  const totals = data.map((d) => series.reduce((sum, s) => sum + (Number(d[s.key]) || 0), 0))
  const max = Math.max(...totals, 1)
  const grandTotal = totals.reduce((sum, t) => sum + t, 0)
  const barWidth = (width - padding * 2) / data.length

  // Máximo 5 marcas de fecha en el eje, sin importar cuántos días haya (7 a
  // 90) — mostrar una por barra con muchos días encimaría el texto.
  const tickCount = Math.min(5, data.length)
  const tickIndexes =
    tickCount <= 1
      ? [0]
      : Array.from({ length: tickCount }, (_, i) => Math.round((i * (data.length - 1)) / (tickCount - 1)))

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={ariaLabel}>
        <line x1={padding} y1={axisY} x2={width - padding} y2={axisY} stroke="#e5e7eb" />
        {data.map((day, index) => {
          const x = padding + index * barWidth
          let cumulative = 0
          return (
            <g key={day.date}>
              {series.map((s) => {
                const value = Number(day[s.key]) || 0
                const barHeight = (value / max) * (axisY - padding - 10)
                const y = axisY - cumulative - barHeight
                cumulative += barHeight
                return (
                  <rect
                    key={s.key}
                    x={x + barWidth * 0.15}
                    y={y}
                    width={barWidth * 0.7}
                    height={Math.max(barHeight, value > 0 ? 1 : 0)}
                    className={s.className}
                  >
                    <title>
                      {formatShortDate(day.date)} — {s.label}: {value}
                    </title>
                  </rect>
                )
              })}
            </g>
          )
        })}
        {tickIndexes.map((index) => (
          <text
            key={index}
            x={padding + index * barWidth + barWidth / 2}
            y={height - 4}
            textAnchor="middle"
            className="fill-gray-400"
            style={{ fontSize: 9 }}
          >
            {formatShortDate(data[index].date)}
          </text>
        ))}
      </svg>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        {series.length > 1 ? (
          <div className="flex flex-wrap gap-3">
            {series.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5 text-xs text-gray-500">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${s.className}`} />
                {s.label}
              </span>
            ))}
          </div>
        ) : (
          <span />
        )}
        {!hideTotal && <span className="text-xs font-semibold text-gray-600">{grandTotal} en total</span>}
      </div>
    </div>
  )
}

const WINDOW_OPTIONS = [7, 30, 90]

type TabKey = 'resumen' | 'actividad' | 'personas' | 'geografia'

const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: 'resumen', label: 'Resumen', icon: '📊' },
  { key: 'actividad', label: 'Actividad', icon: '📈' },
  { key: 'personas', label: 'Personas', icon: '🧑‍🤝‍🧑' },
  { key: 'geografia', label: 'Geografía', icon: '🌎' },
]

export function AnalyticsPage() {
  const [windowDays, setWindowDays] = useState(30)
  const [data, setData] = useState<AnalyticsOverview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<TabKey>('resumen')
  const [funnelStage, setFunnelStage] = useState<FunnelStage | null>(null)
  const [funnelUsers, setFunnelUsers] = useState<FunnelStageUser[] | 'loading' | 'error' | null>(null)

  useEffect(() => {
    setData(null)
    setError(null)
    setFunnelStage(null)
    setFunnelUsers(null)
    api
      .get<AnalyticsOverview>('/admin/analytics/overview', { params: { days: windowDays } })
      .then((res) => setData(res.data))
      .catch(() => setError('No se pudieron cargar las métricas.'))
  }, [windowDays])

  function selectFunnelStage(stage: FunnelStage) {
    if (funnelStage === stage) {
      setFunnelStage(null)
      return
    }
    setFunnelStage(stage)
    setFunnelUsers('loading')
    api
      .get<FunnelStageUser[]>('/admin/analytics/funnel-users', { params: { stage, days: windowDays } })
      .then((res) => setFunnelUsers(res.data))
      .catch(() => setFunnelUsers('error'))
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-5xl px-5 py-7">
        <PageHeader
          title="Analíticas"
          description="Comportamiento real de las personas en la app — nunca incluye actividad de personajes IA."
          actions={
            <div className="flex gap-1.5">
              {WINDOW_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setWindowDays(option)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                    windowDays === option ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {option} días
                </button>
              ))}
            </div>
          }
        />

        <div className="mt-5 flex gap-1 overflow-x-auto border-b border-gray-200">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                tab === t.key
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
              }`}
            >
              <span aria-hidden>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {!data && !error && <p className="mt-6 text-sm text-gray-500">Cargando...</p>}

        {data && (
          <div className="mt-6 flex flex-col gap-6">
            {tab === 'resumen' && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Registros" value={data.signups.total} hint={`últimos ${data.windowDays} días`} />
                  <Stat
                    label="Onboarding completo"
                    value={formatPercent(data.onboarding.rate)}
                    hint={`${data.onboarding.completedProfiles} de ${data.onboarding.totalRegistered} cuentas`}
                  />
                  <Stat label="Matches" value={data.matches.total} hint={`últimos ${data.windowDays} días`} />
                  <Stat label="Mensajes" value={data.messages.total} hint={`últimos ${data.windowDays} días`} />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <Stat label="Activos hoy (DAU)" value={data.activeUsers.dau} />
                  <Stat label="Activos 7 días (WAU)" value={data.activeUsers.wau} />
                  <Stat label="Activos 30 días (MAU)" value={data.activeUsers.mau} />
                </div>

                <Card
                  title="Retención por cohorte"
                  description="De quienes se registraron hace ~N días, qué porcentaje seguía activo N días después."
                >
                  <div className="grid grid-cols-3 gap-3">
                    <Stat
                      label="D1"
                      value={formatPercent(data.retention.d1.rate)}
                      hint={`${data.retention.d1.retained} de ${data.retention.d1.cohortSize}`}
                    />
                    <Stat
                      label="D7"
                      value={formatPercent(data.retention.d7.rate)}
                      hint={`${data.retention.d7.retained} de ${data.retention.d7.cohortSize}`}
                    />
                    <Stat
                      label="D30"
                      value={formatPercent(data.retention.d30.rate)}
                      hint={`${data.retention.d30.retained} de ${data.retention.d30.cohortSize}`}
                    />
                  </div>
                  {data.retention.d1.cohortSize === 0 && (
                    <p className="mt-3 text-xs text-gray-400">
                      Todavía no hay suficientes registros con la antigüedad necesaria para calcular esto de forma
                      confiable.
                    </p>
                  )}
                </Card>

                <Card title="Comunidad">
                  <div className="grid grid-cols-3 gap-3">
                    <Stat label="Publicaciones" value={data.community.questions} />
                    <Stat label="Comentarios" value={data.community.comments} />
                    <Stat label="Likes" value={data.community.likes} />
                  </div>
                </Card>
              </>
            )}

            {tab === 'actividad' && (
              <>
                <Card title="Registros por día">
                  <DailyBarChart
                    data={data.signups.byDay}
                    series={[{ key: 'count', className: 'fill-brand-500', label: 'Registros' }]}
                    ariaLabel="Registros por día"
                  />
                </Card>

                <Card title="Swipes por día" description="Likes vs. Pass, solo de personas reales.">
                  <DailyBarChart
                    data={data.swipes.byDay}
                    series={[
                      { key: 'likes', className: 'fill-emerald-500', label: 'Likes' },
                      { key: 'passes', className: 'fill-gray-300', label: 'Pass' },
                    ]}
                    ariaLabel="Swipes por día"
                    hideTotal
                  />
                  <p className="mt-2 text-xs text-gray-500">
                    {data.swipes.total} swipes en total ({data.swipes.likes} likes, {data.swipes.passes} pass).
                  </p>
                </Card>

                <Card title="Matches por día">
                  <DailyBarChart
                    data={data.matches.byDay}
                    series={[{ key: 'count', className: 'fill-brand-500', label: 'Matches' }]}
                    ariaLabel="Matches por día"
                  />
                </Card>

                <Card title="Mensajes por día" description="Solo mensajes enviados por personas reales.">
                  <DailyBarChart
                    data={data.messages.byDay}
                    series={[{ key: 'count', className: 'fill-brand-500', label: 'Mensajes' }]}
                    ariaLabel="Mensajes por día"
                  />
                </Card>
              </>
            )}

            {tab === 'personas' && (
              <>
                <Card
                  title="Embudo de registro"
                  description={`De quienes se registraron en los últimos ${data.windowDays} días, en qué paso se quedaron — desde crear la cuenta hasta llegar a ver personas para hacer match. Clic en un paso para ver quiénes son.`}
                >
                  <RankedBarList
                    rows={[
                      {
                        label: 'Llegaron a ver personas para hacer match',
                        value: data.funnel.reachedDiscover,
                        onClick: () => selectFunnelStage('reachedDiscover'),
                        active: funnelStage === 'reachedDiscover',
                      },
                      {
                        label: 'Completaron el perfil, pero no llegaron a ver a nadie',
                        value: data.funnel.completedNoActivity,
                        onClick: () => selectFunnelStage('completedNoActivity'),
                        active: funnelStage === 'completedNoActivity',
                      },
                      {
                        label: 'Subieron fotos pero no terminaron el perfil',
                        value: data.funnel.startedIncomplete,
                        onClick: () => selectFunnelStage('startedIncomplete'),
                        active: funnelStage === 'startedIncomplete',
                      },
                      {
                        label: 'Nunca llegaron a subir fotos',
                        value: data.funnel.neverStarted,
                        onClick: () => selectFunnelStage('neverStarted'),
                        active: funnelStage === 'neverStarted',
                      },
                    ]}
                    emptyHint="Sin registros todavía en este período."
                  />
                  {data.funnel.total > 0 && (
                    <p className="mt-3 text-xs text-gray-500">
                      {data.funnel.total} registros en total ·{' '}
                      {Math.round((data.funnel.reachedDiscover / data.funnel.total) * 100)}% llegó a ver personas para
                      hacer match.
                    </p>
                  )}

                  {funnelStage && (
                    <div className="mt-4 border-t border-gray-100 pt-3">
                      {funnelUsers === 'loading' && <p className="text-xs text-gray-400">Cargando...</p>}
                      {funnelUsers === 'error' && <p className="text-xs text-red-600">No se pudo cargar la lista.</p>}
                      {funnelUsers && funnelUsers !== 'loading' && funnelUsers !== 'error' && (
                        <>
                          {funnelUsers.length === 0 ? (
                            <p className="text-xs text-gray-400">Nadie en este paso todavía.</p>
                          ) : (
                            <ul className="flex max-h-72 flex-col divide-y divide-gray-100 overflow-y-auto">
                              {funnelUsers.map((user) => (
                                <li key={user.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-gray-800">{user.name ?? user.email}</p>
                                    <p className="text-xs text-gray-400">
                                      {user.name ? user.email + ' · ' : ''}
                                      registrado {new Date(user.createdAt).toLocaleString()}
                                    </p>
                                  </div>
                                  <Link
                                    to={`/admin/users/${user.id}/activity`}
                                    className="shrink-0 text-xs font-semibold text-brand-600 hover:text-brand-700"
                                  >
                                    Ver ficha →
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </Card>

                <Card
                  title="De dónde vienen"
                  description={`Fuente de la visita al momento de registrarse, últimos ${data.windowDays} días.`}
                >
                  <RankedBarList
                    rows={data.signupSources.map((row) => ({ label: row.source, value: row.count }))}
                    emptyHint="Sin registros todavía en este período."
                  />
                </Card>

                <Card
                  title="Qué buscan"
                  description="Personas reales con perfil creado, sin importar antigüedad. Se puede marcar más de una opción."
                >
                  <RankedBarList
                    rows={data.demographics.intentions.map((row) => ({
                      label: INTENTION_LABELS[row.intention] ?? row.intention,
                      value: row.count,
                    }))}
                    emptyHint="Todavía no hay perfiles con esto marcado."
                  />
                </Card>

                <Card title="Género" description="Personas reales con perfil creado, sin importar antigüedad.">
                  <RankedBarList
                    rows={data.demographics.gender.map((row) => ({
                      label: GENDER_LABELS[row.gender as Gender] ?? row.gender,
                      value: row.count,
                    }))}
                    emptyHint="Todavía no hay perfiles creados."
                  />
                </Card>
              </>
            )}

            {tab === 'geografia' && (
              <>
                <Card
                  title="País que más interactúa"
                  description={`Swipes, mensajes y actividad de comunidad de personas reales, últimos ${data.windowDays} días.`}
                >
                  <RankedBarList
                    rows={data.demographics.countryActivity.map((row) => ({ label: row.country, value: row.count }))}
                    emptyHint="Sin actividad todavía en este período."
                  />
                </Card>

                <Card
                  title="Con quién habla más María José"
                  description={`País de origen de las personas reales, por volumen de mensajes con el personaje destacado — últimos ${data.windowDays} días.`}
                >
                  <RankedBarList
                    rows={data.featuredNpcByCountry.map((row) => ({
                      label: row.country,
                      value: row.messageCount,
                      hint: `${row.userCount} persona${row.userCount === 1 ? '' : 's'}`,
                    }))}
                    emptyHint="Todavía no hay conversaciones con el personaje destacado en este período."
                  />
                </Card>

                <Card
                  title="Mapa de actividad"
                  description="Clic en un país para ver sus métricas: género, qué buscan, actividad y conversaciones con María José."
                >
                  <Suspense fallback={<p className="text-sm text-gray-400">Cargando mapa...</p>}>
                    <WorldMapCard data={data.demographics.countryActivity} featuredNpcByCountry={data.featuredNpcByCountry} />
                  </Suspense>
                </Card>
              </>
            )}
          </div>
        )}
      </main>
    </AdminShell>
  )
}
