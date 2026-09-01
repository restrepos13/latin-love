import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminShell } from '../components/admin/AdminShell'
import { Badge, Card, EmptyState, PageHeader, Stat } from '../components/admin/ui'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import type { NpcSummary, Report, ReportsResponse } from '../types'

// Cuántos reportes pendientes se muestran en el resumen antes de mandar a la
// pantalla completa. El resumen responde "¿hay algo que atender?", no sustituye
// la bandeja de moderación.
const PREVIEW_SIZE = 5

export function AdminPage() {
  const user = useAuthStore((state) => state.user)
  const hasFullAccess = user?.role === 'DEV'

  const [reports, setReports] = useState<Report[]>([])
  const [npcs, setNpcs] = useState<NpcSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  function load() {
    setIsLoading(true)
    setLoadError(false)
    Promise.all([
      api.get<ReportsResponse>('/admin/reports', { params: { page: 1 } }),
      api.get<NpcSummary[]>('/admin/npcs'),
    ])
      .then(([reportsRes, npcsRes]) => {
        setReports(reportsRes.data.items)
        setNpcs(npcsRes.data)
      })
      // Antes esto se tragaba el error y dejaba reports/npcs en [], que se
      // ve EXACTAMENTE igual que "todo revisado" / "ninguno activo" — un
      // fallo de red quedaba disfrazado de buen estado, sin forma de que un
      // admin distinguiera las dos cosas.
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  const pending = reports.filter((report) => report.status === 'PENDING')
  const featured = npcs.filter((npc) => npc.matchBehavior === 'FEATURED_MATCH')
  const decorative = npcs.filter((npc) => npc.matchBehavior === 'DECORATIVE_REJECT')
  const activeFeatured = featured.filter((npc) => npc.active)

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-4xl px-5 py-7">
        <PageHeader
          title="Resumen"
          description="Estado general de la comunidad y lo que necesita atención hoy."
        />

        {loadError && (
          <p className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">
            No se pudo cargar el resumen — esto no significa que no haya nada pendiente.
            <button type="button" onClick={load} className="shrink-0 font-semibold underline">
              Reintentar
            </button>
          </p>
        )}

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="Reportes pendientes"
            value={isLoading || loadError ? '—' : pending.length}
            tone={loadError ? 'neutral' : pending.length > 0 ? 'alert' : 'good'}
            hint={loadError ? 'No se pudo cargar' : pending.length > 0 ? 'Requieren revisión' : 'Todo revisado'}
          />
          <Stat
            label="Personaje destacado"
            value={isLoading || loadError ? '—' : activeFeatured.length}
            tone={loadError ? 'neutral' : activeFeatured.length === 0 ? 'alert' : 'neutral'}
            hint={loadError ? 'No se pudo cargar' : activeFeatured.length === 0 ? 'Ninguno activo' : 'Activo y conversando'}
          />
          <Stat
            label="Perfiles de ambiente"
            value={isLoading || loadError ? '—' : decorative.length}
            tone={loadError ? 'neutral' : decorative.length === 0 ? 'alert' : 'neutral'}
            hint={loadError ? 'No se pudo cargar' : decorative.length === 0 ? 'Descubrir se ve vacío' : 'En el pool'}
          />
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <Card
            title="Reportes pendientes"
            description="Lo más reciente que han denunciado los usuarios."
            actions={
              <Link
                to="/admin/reports"
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Ver todos
              </Link>
            }
          >
            {isLoading ? (
              <p className="py-4 text-sm text-gray-500">Cargando...</p>
            ) : loadError ? (
              <p className="py-4 text-sm text-red-600">No se pudo cargar — usa "Reintentar" arriba.</p>
            ) : pending.length === 0 ? (
              <EmptyState
                icon="✅"
                title="Nada pendiente"
                hint="No hay denuncias sin revisar en este momento."
              />
            ) : (
              <ul className="-mx-5 -my-4 divide-y divide-gray-100">
                {pending.slice(0, PREVIEW_SIZE).map((report) => (
                  <li key={report.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-900">
                        {report.targetUser.email}
                      </p>
                      <p className="truncate text-xs text-gray-500">{report.reason}</p>
                    </div>
                    {report.targetUser.suspendedAt ? (
                      <Badge tone="muted">Suspendida</Badge>
                    ) : (
                      <Badge tone="pending">Pendiente</Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* El bloque de atajos solo se arma con lo que esta cuenta puede
              abrir. Un atajo visible pero inaccesible sería exactamente la
              pista que este panel no debe dar. */}
          {hasFullAccess && (
            <Card title="Accesos rápidos">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { to: '/admin/decorative-bots', icon: '🎭', label: 'Perfiles de ambiente' },
                  { to: '/admin/image-gen', icon: '🖼️', label: 'Generar imágenes' },
                  { to: '/admin/campaigns', icon: '📣', label: 'Campañas' },
                  { to: '/admin/audit', icon: '🩺', label: 'Diagnóstico con IA' },
                  { to: '/admin/ai-usage', icon: '💳', label: 'Gasto de IA' },
                  { to: '/admin/bugs', icon: '🐛', label: 'Errores' },
                ].map((shortcut) => (
                  <Link
                    key={shortcut.to}
                    to={shortcut.to}
                    className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2.5 text-sm font-medium text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                  >
                    <span aria-hidden>{shortcut.icon}</span>
                    <span className="truncate">{shortcut.label}</span>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      </main>
    </AdminShell>
  )
}
