import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import type { NpcMetrics } from '../../types'

function formatDate(value: string | null): string {
  if (!value) return 'Nunca'
  return new Date(value).toLocaleString()
}

function formatLatency(ms: number | null): string {
  if (ms == null) return 'Sin datos aún'
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds} seg`
  return `${Math.floor(seconds / 60)} min ${seconds % 60} seg`
}

function StatCard({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'muted' }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3">
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-extrabold tabular-nums ${tone === 'muted' ? 'text-gray-400' : 'text-gray-900'}`}>
        {value}
      </p>
    </div>
  )
}

interface NpcMetricsPanelProps {
  npcId: string
  // El panel se desmonta al colapsar (AdminPage lo renderiza condicionalmente)
  // y se remonta al volver a abrirlo — sin este cache en el padre, cada
  // toggle abrir/cerrar volvía a pedir /metrics desde cero.
  cached?: NpcMetrics
  onLoaded: (metrics: NpcMetrics) => void
}

export function NpcMetricsPanel({ npcId, cached, onLoaded }: NpcMetricsPanelProps) {
  const [metrics, setMetrics] = useState<NpcMetrics | null>(cached ?? null)
  const [isLoading, setIsLoading] = useState(!cached)

  useEffect(() => {
    if (cached) return
    setIsLoading(true)
    api
      .get<NpcMetrics>(`/admin/npcs/${npcId}/metrics`)
      .then((res) => {
        setMetrics(res.data)
        onLoaded(res.data)
      })
      .finally(() => setIsLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [npcId])

  if (isLoading) return <p className="text-sm text-gray-400">Cargando métricas...</p>
  if (!metrics) return <p className="text-sm text-gray-400">No se pudieron cargar las métricas.</p>

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Mensajes enviados" value={String(metrics.messagesSent)} />
        <StatCard label="Mensajes recibidos" value={String(metrics.messagesReceived)} />
        <StatCard label="Matches activos" value={String(metrics.matchesActive)} />
        <StatCard label="Matches pendientes" value={String(metrics.matchesPending)} />
        <StatCard label="Likes recibidos" value={String(metrics.likesReceived)} />
        <StatCard label="Latencia promedio real" value={formatLatency(metrics.avgReplyLatencyMs)} />
        <StatCard label="Conversaciones totales" value={String(metrics.matchesTotal)} />
        <StatCard label="Última actividad" value={formatDate(metrics.lastActiveAt)} tone="muted" />
      </div>
      <p className="mt-2 text-xs text-gray-400">
        La latencia promedio se calcula con las diferencias reales entre el último mensaje del usuario y la
        respuesta del personaje — no es el rango configurado, es lo que de verdad ha pasado.
      </p>
    </div>
  )
}
