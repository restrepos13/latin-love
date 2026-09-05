import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminShell } from '../components/admin/AdminShell'
import { api } from '../lib/api'
import type { AiUsagePeriodPoint, AiUsageResponse } from '../types'

// Las 16 features conocidas que ya escriben en AiUsageLog (ver recordAiUsage
// en bedrock.ts y sus demás callers) — antes solo 3 tenían nombre legible,
// el resto se veía como el string crudo (ej. "cupido_ia_flechazo").
const FEATURE_LABELS: Record<string, string> = {
  extract_interests: 'Extracción de intereses',
  npc_suggest: 'Sugerencias de personajes',
  decorative_bot_suggest: 'Sugerencia de bot decorativo',
  campaign_email_generate: 'Generación de correo de campaña',
  audit_chat: 'Chat de diagnóstico',
  npc_chat_reply: 'Respuesta de personaje en chat',
  account_claim_suggest_reply: 'Sugerencia de respuesta a reclamación',
  error_diagnose: 'Diagnóstico de errores',
  cupido_ia_flechazo: 'Cupido IA — Flechazo',
  cupido_ia_profile_tips: 'Cupido IA — Consejos de perfil',
  cupido_ia_openers: 'Cupido IA — Frases para romper el hielo',
  cupido_ia_expand_tip: 'Cupido IA — Ampliar consejo',
  message_translation: 'Traducción de mensajes',
  npc_relationship_summary: 'Resumen de relación con personaje',
  selfie_verification: 'Verificación de selfie',
  id_document_verification: 'Verificación de documento de identidad',
  npc_reply_router: 'Enrutador de respuesta de personaje',
  image_prompt_optimize: 'Optimización de prompt de imagen',
  image_generation: 'Generación de imagen',
}

function featureLabel(feature: string): string {
  return FEATURE_LABELS[feature] ?? feature
}

function formatUsd(value: number): string {
  return `$${value.toFixed(value < 1 ? 4 : 2)}`
}

const MONTH_NAMES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

type Granularity = 'day' | 'week' | 'month' | 'semester' | 'year'

const GRANULARITY_OPTIONS: { key: Granularity; label: string }[] = [
  { key: 'day', label: 'Día' },
  { key: 'week', label: 'Semana' },
  { key: 'month', label: 'Mes' },
  { key: 'semester', label: 'Semestre' },
  { key: 'year', label: 'Año' },
]

// Cada granularidad guarda su período distinto (YYYY-MM-DD, YYYY-Www,
// YYYY-MM, YYYY-Sn, YYYY) — acá se formatea cada uno a algo corto y legible
// para el eje del gráfico.
function formatPeriodLabel(period: string, granularity: Granularity): string {
  switch (granularity) {
    case 'day': {
      const [, month, day] = period.split('-')
      return `${Number(day)} ${MONTH_NAMES[Number(month) - 1]}`
    }
    case 'week': {
      const [year, week] = period.split('-W')
      return `Sem ${Number(week)} '${year.slice(2)}`
    }
    case 'month': {
      const [year, month] = period.split('-')
      return `${MONTH_NAMES[Number(month) - 1]} '${year.slice(2)}`
    }
    case 'semester': {
      const [year, sem] = period.split('-')
      return `${sem} '${year.slice(2)}`
    }
    case 'year':
      return period
  }
}

// Mismo patrón de barras a mano que el resto del panel (DailyBarChart en
// AnalyticsPage.tsx) — con fecha/período visible en el eje y el total real
// debajo, no solo las barras solas.
function PeriodCostChart({ points, granularity }: { points: AiUsagePeriodPoint[]; granularity: Granularity }) {
  if (points.length === 0) {
    return <p className="text-sm text-gray-400">Sin datos todavía en este período.</p>
  }

  const width = 600
  const height = 170
  const padding = 24
  const axisY = height - padding - 14
  const max = Math.max(...points.map((p) => p.costUsd), 0.0001)
  const barWidth = (width - padding * 2) / points.length
  const totalCostUsd = points.reduce((sum, p) => sum + p.costUsd, 0)
  const totalCalls = points.reduce((sum, p) => sum + p.calls, 0)

  const tickCount = Math.min(6, points.length)
  const tickIndexes =
    tickCount <= 1 ? [0] : Array.from({ length: tickCount }, (_, i) => Math.round((i * (points.length - 1)) / (tickCount - 1)))

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Gasto de IA por período">
        <line x1={padding} y1={axisY} x2={width - padding} y2={axisY} stroke="#e5e7eb" />
        {points.map((point, index) => {
          const barHeight = (point.costUsd / max) * (axisY - padding - 10)
          const x = padding + index * barWidth
          const y = axisY - barHeight
          return (
            <rect
              key={point.period}
              x={x + barWidth * 0.15}
              y={y}
              width={barWidth * 0.7}
              height={Math.max(barHeight, point.costUsd > 0 ? 1 : 0)}
              rx={1}
              className="fill-brand-500"
            >
              <title>
                {formatPeriodLabel(point.period, granularity)} — {formatUsd(point.costUsd)} ({point.calls} llamadas)
              </title>
            </rect>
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
            {formatPeriodLabel(points[index].period, granularity)}
          </text>
        ))}
      </svg>
      <p className="mt-1 text-xs font-semibold text-gray-600">
        {formatUsd(totalCostUsd)} en total · {totalCalls} llamada{totalCalls === 1 ? '' : 's'}
      </p>
    </div>
  )
}

export function AiUsagePage() {
  const [usage, setUsage] = useState<AiUsageResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [granularity, setGranularity] = useState<Granularity>('day')

  useEffect(() => {
    api
      .get<AiUsageResponse>('/admin/ai-usage')
      .then((res) => setUsage(res.data))
      .catch(() => setError('No se pudo cargar el gasto de IA. Intenta recargar la página.'))
      .finally(() => setIsLoading(false))
  }, [])

  const pointsByGranularity: Record<Granularity, AiUsagePeriodPoint[] | undefined> = {
    day: usage?.byDay,
    week: usage?.byWeek,
    month: usage?.byMonth,
    semester: usage?.bySemester,
    year: usage?.byYear,
  }

  return (
    <AdminShell>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold text-brand-600">Gasto de IA</h1>
        <p className="mt-1 text-sm text-gray-500">
          Cada llamada exitosa a Bedrock queda registrada acá con sus tokens reales — todo el historial.
        </p>

        {isLoading && <p className="mt-4 text-gray-500">Cargando...</p>}
        {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

        {usage && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-gray-500">Gasto total</p>
                <p className="mt-1 text-2xl font-extrabold text-gray-900 tabular-nums">
                  {formatUsd(usage.totalCostUsd)}
                </p>
              </div>
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-gray-500">Llamadas totales</p>
                <p className="mt-1 text-2xl font-extrabold text-gray-900 tabular-nums">{usage.totalCalls}</p>
              </div>
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-gray-500">Costo promedio / llamada</p>
                <p className="mt-1 text-2xl font-extrabold text-gray-900 tabular-nums">
                  {usage.totalCalls > 0 ? formatUsd(usage.totalCostUsd / usage.totalCalls) : '$0.00'}
                </p>
              </div>
            </div>

            {usage.unpricedCalls > 0 && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                ⚠️ {usage.unpricedCalls} llamada{usage.unpricedCalls === 1 ? '' : 's'} de las de arriba no tienen precio
                cargado todavía (modelo sin entrada en aiPricing.ts) — cuentan como $0, así que el gasto real es más
                alto de lo que se ve acá.
              </p>
            )}

            <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-gray-800">Gasto por período</h2>
                <div className="flex gap-1">
                  {GRANULARITY_OPTIONS.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setGranularity(option.key)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        granularity === option.key ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3">
                <PeriodCostChart points={pointsByGranularity[granularity] ?? []} granularity={granularity} />
              </div>
            </section>

            <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-gray-800">Desglose por función</h2>
              {usage.byFeature.length === 0 && <p className="mt-2 text-sm text-gray-400">Sin datos todavía.</p>}
              <div className="mt-3 flex flex-col gap-2">
                {usage.byFeature.map((feature) => (
                  <div key={feature.feature} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700">{featureLabel(feature.feature)}</span>
                    <span className="tabular-nums text-gray-500">
                      {formatUsd(feature.costUsd)} · {feature.calls} llamadas
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-gray-800">Desglose por modelo</h2>
              {usage.byModel.length === 0 && <p className="mt-2 text-sm text-gray-400">Sin datos todavía.</p>}
              <div className="mt-3 flex flex-col gap-2">
                {usage.byModel.map((model) => (
                  <div key={model.model} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate text-gray-700">
                      {model.model}
                      {!model.hasPricing && (
                        <span className="ml-1.5 shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                          sin precio
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 tabular-nums text-gray-500">
                      {formatUsd(model.costUsd)} · {model.calls} llamadas
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-gray-800">Llamadas recientes</h2>
              {usage.recent.length === 0 && <p className="mt-2 text-sm text-gray-400">Sin llamadas todavía.</p>}
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs text-gray-400">
                      <th className="pb-2 font-medium">Función</th>
                      <th className="pb-2 font-medium">Tokens (in/out)</th>
                      <th className="pb-2 font-medium">Costo</th>
                      <th className="pb-2 font-medium">Cuándo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {usage.recent.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2 text-gray-700">{featureLabel(entry.feature)}</td>
                        <td className="py-2 tabular-nums text-gray-500">
                          {entry.inputTokens} / {entry.outputTokens}
                        </td>
                        <td className="py-2 tabular-nums text-gray-500">{formatUsd(entry.estimatedCostUsd)}</td>
                        <td className="py-2 text-gray-400">{new Date(entry.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </AdminShell>
  )
}
