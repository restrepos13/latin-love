import { useEffect, useState } from 'react'
import { AdminShell } from '../../components/admin/AdminShell'
import { Card, PageHeader, Stat } from '../../components/admin/ui'
import { api } from '../../lib/api'
import type { AnalyticsOverview } from '../../types'

function formatPercent(rate: number | null): string {
  if (rate === null) return '—'
  return `${Math.round(rate * 100)}%`
}

// Mismo patrón que DailyCostChart en AiUsagePage.tsx — SVG a mano, sin
// librería, consistente con el resto del panel. `series` puede traer más de
// una barra por día (ej. likes/passes) apiladas una sobre otra.
function DailyBarChart({
  data,
  series,
  ariaLabel,
}: {
  data: { date: string; [key: string]: number | string }[]
  series: { key: string; className: string; label: string }[]
  ariaLabel: string
}) {
  if (data.length === 0) {
    return <p className="text-sm text-gray-400">Sin datos todavía en este período.</p>
  }

  const width = 600
  const height = 160
  const padding = 24
  const totals = data.map((d) => series.reduce((sum, s) => sum + (Number(d[s.key]) || 0), 0))
  const max = Math.max(...totals, 1)
  const barWidth = (width - padding * 2) / data.length

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={ariaLabel}>
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#e5e7eb" />
        {data.map((day, index) => {
          const x = padding + index * barWidth
          let cumulative = 0
          return (
            <g key={day.date}>
              {series.map((s) => {
                const value = Number(day[s.key]) || 0
                const barHeight = (value / max) * (height - padding * 2 - 10)
                const y = height - padding - cumulative - barHeight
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
                      {day.date} — {s.label}: {value}
                    </title>
                  </rect>
                )
              })}
            </g>
          )
        })}
      </svg>
      {series.length > 1 && (
        <div className="mt-1 flex flex-wrap gap-3">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5 text-xs text-gray-500">
              <span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${s.className}`} />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

const WINDOW_OPTIONS = [7, 30, 90]

export function AnalyticsPage() {
  const [windowDays, setWindowDays] = useState(30)
  const [data, setData] = useState<AnalyticsOverview | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setData(null)
    setError(null)
    api
      .get<AnalyticsOverview>('/admin/analytics/overview', { params: { days: windowDays } })
      .then((res) => setData(res.data))
      .catch(() => setError('No se pudieron cargar las métricas.'))
  }, [windowDays])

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
                  className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                    windowDays === option ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {option} días
                </button>
              ))}
            </div>
          }
        />

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {!data && !error && <p className="mt-4 text-sm text-gray-500">Cargando...</p>}

        {data && (
          <div className="mt-6 flex flex-col gap-6">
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
                  Todavía no hay suficientes registros con la antigüedad necesaria para calcular esto de forma confiable.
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
          </div>
        )}
      </main>
    </AdminShell>
  )
}
