import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Navbar } from '../components/Navbar'
import { api } from '../lib/api'
import type { AiUsageResponse } from '../types'

const FEATURE_LABELS: Record<string, string> = {
  extract_interests: 'Extracción de intereses',
  npc_suggest: 'Sugerencias de personajes',
  audit_chat: 'Chat de diagnóstico',
}

function formatUsd(value: number): string {
  return `$${value.toFixed(value < 1 ? 4 : 2)}`
}

function DailyCostChart({ byDay }: { byDay: AiUsageResponse['byDay'] }) {
  if (byDay.length === 0) {
    return <p className="text-sm text-gray-400">Sin datos todavía en los últimos 30 días.</p>
  }

  const width = 600
  const height = 160
  const padding = 24
  const max = Math.max(...byDay.map((d) => d.costUsd), 0.0001)
  const barWidth = (width - padding * 2) / byDay.length

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Gasto diario de IA">
      <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#e5e7eb" />
      {byDay.map((day, index) => {
        const barHeight = (day.costUsd / max) * (height - padding * 2 - 10)
        const x = padding + index * barWidth
        const y = height - padding - barHeight
        return (
          <g key={day.date}>
            <rect
              x={x + barWidth * 0.15}
              y={y}
              width={barWidth * 0.7}
              height={Math.max(barHeight, 1)}
              rx={2}
              className="fill-brand-500"
            >
              <title>
                {day.date}: {formatUsd(day.costUsd)}
              </title>
            </rect>
          </g>
        )
      })}
      <text x={padding} y={14} className="fill-gray-400 text-[10px]">
        {formatUsd(max)}
      </text>
    </svg>
  )
}

export function AiUsagePage() {
  const [usage, setUsage] = useState<AiUsageResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<AiUsageResponse>('/admin/ai-usage')
      .then((res) => setUsage(res.data))
      .catch(() => setError('No se pudo cargar el gasto de IA. Intenta recargar la página.'))
      .finally(() => setIsLoading(false))
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold text-brand-600">Gasto de IA</h1>
        <p className="mt-1 text-sm text-gray-500">
          Cada llamada exitosa a Bedrock queda registrada acá con sus tokens reales — últimos 30 días.
        </p>

        {isLoading && <p className="mt-4 text-gray-500">Cargando...</p>}
        {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

        {usage && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-gray-500">Gasto total (30 días)</p>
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

            <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-gray-800">Gasto por día</h2>
              <div className="mt-3">
                <DailyCostChart byDay={usage.byDay} />
              </div>
            </section>

            <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-gray-800">Desglose por función</h2>
              {usage.byFeature.length === 0 && <p className="mt-2 text-sm text-gray-400">Sin datos todavía.</p>}
              <div className="mt-3 flex flex-col gap-2">
                {usage.byFeature.map((feature) => (
                  <div key={feature.feature} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700">{FEATURE_LABELS[feature.feature] ?? feature.feature}</span>
                    <span className="tabular-nums text-gray-500">
                      {formatUsd(feature.costUsd)} · {feature.calls} llamadas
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
                        <td className="py-2 text-gray-700">{FEATURE_LABELS[entry.feature] ?? entry.feature}</td>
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
    </div>
  )
}
