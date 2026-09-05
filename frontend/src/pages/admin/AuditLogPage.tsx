import { useEffect, useState } from 'react'
import { AdminShell } from '../../components/admin/AdminShell'
import { Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'
import type { AuditLogEntry, AuditLogResponse } from '../../types'

// Un nombre de acción legible por cada slug de AUDIT_ACTIONS en el backend
// (lib/auditLog.ts) — si se agrega una acción nueva y no se le pone nombre
// acá, se ve el slug crudo (ej. "npc.create"), que sigue siendo entendible,
// así que no hace falta mantener esto perfectamente sincronizado.
const ACTION_LABELS: Record<string, string> = {
  'report.resolve': 'Resolvió un reporte',
  'user.suspend': 'Suspendió una cuenta',
  'user.unsuspend': 'Reactivó una cuenta',
  'user.verify_email': 'Verificó un correo a mano',
  'user.force_logout': 'Forzó cierre de sesión',
  'setting.update': 'Cambió un ajuste',
  'error.status_update': 'Cambió el estado de un error',
  'error.delete': 'Borró un error',
  'handoff.retry': 'Reintentó un traspaso',
  'support.reply': 'Respondió un ticket de soporte',
  'support.status_update': 'Cambió el estado de un ticket',
  'npc.create': 'Creó un personaje',
  'npc.update': 'Editó un personaje',
  'npc.active_toggle': 'Activó/desactivó un personaje',
  'npc.delete': 'Borró un personaje',
  'npc.photo_add': 'Agregó una foto a un personaje',
  'npc.photo_delete': 'Borró una foto de un personaje',
  'banned_word.create': 'Agregó una palabra prohibida',
  'banned_word.delete': 'Quitó una palabra prohibida',
  'event.create': 'Creó un evento',
  'event.update': 'Editó un evento',
  'event.delete': 'Borró un evento',
  'staff.invite': 'Invitó a alguien al equipo',
  'staff.role_change': 'Cambió un rol de equipo',
  'staff.invite_revoke': 'Revocó una invitación',
  'staff.remove': 'Eliminó una cuenta de equipo',
  'template.create': 'Creó una plantilla de correo',
  'template.update': 'Editó una plantilla de correo',
  'template.delete': 'Borró una plantilla de correo',
  'campaign.create': 'Creó una campaña',
  'campaign.start': 'Inició una campaña',
  'campaign.cancel': 'Canceló una campaña',
}

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

// Mismo tamaño de página que AUDIT_LOG_PAGE_SIZE en admin.router.ts — solo
// para calcular cuántas páginas hay en total y mostrarlo, el límite real lo
// sigue poniendo el backend.
const PAGE_SIZE = 50

function MetadataDetail({ metadata }: { metadata: Record<string, unknown> | null }) {
  if (!metadata || Object.keys(metadata).length === 0) return null
  return (
    <pre className="mt-2 overflow-x-auto rounded-lg bg-gray-50 p-2 text-xs text-gray-600">
      {JSON.stringify(metadata, null, 2)}
    </pre>
  )
}

export function AuditLogPage() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([])
  const [availableActions, setAvailableActions] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const [actionFilter, setActionFilter] = useState('')
  const [actorFilter, setActorFilter] = useState('')

  function load(targetPage: number) {
    setIsLoading(true)
    setError(null)
    api
      .get<AuditLogResponse>('/admin/audit-log', {
        params: {
          page: targetPage,
          action: actionFilter || undefined,
          actorEmail: actorFilter || undefined,
        },
      })
      .then((res) => {
        setEntries(res.data.items)
        setHasMore(res.data.hasMore)
        setTotal(res.data.total)
        setAvailableActions(res.data.availableActions)
        setPage(targetPage)
      })
      .catch(() => setError('No se pudo cargar el registro de auditoría.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFilter, actorFilter])

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-4xl px-5 py-7">
        <PageHeader
          title="Auditoría"
          description="Quién hizo qué acción sensible del panel y cuándo — suspender, cambiar un rol, editar un personaje, resolver un reporte, etc."
        />

        <div className="mt-6 flex flex-wrap gap-2">
          <input
            value={actorFilter}
            onChange={(event) => setActorFilter(event.target.value)}
            placeholder="Filtrar por correo de quien hizo la acción..."
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <select
            value={actionFilter}
            onChange={(event) => setActionFilter(event.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          >
            <option value="">Todas las acciones</option>
            {availableActions.map((action) => (
              <option key={action} value={action}>
                {actionLabel(action)}
              </option>
            ))}
          </select>
        </div>

        <p className="mt-3 text-sm text-gray-500">{total} registro{total === 1 ? '' : 's'} en total.</p>

        {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        <div className="mt-3 flex flex-col gap-2">
          {isLoading && <p className="text-sm text-gray-500">Cargando...</p>}
          {!isLoading && entries.length === 0 && (
            <Card>
              <EmptyState icon="📜" title="Nada por acá todavía" hint="Las acciones sensibles del panel van a aparecer aquí." />
            </Card>
          )}
          {entries.map((entry) => (
            <Card key={entry.id} className="!py-0">
              <button
                type="button"
                onClick={() => setExpandedId((current) => (current === entry.id ? null : entry.id))}
                className="w-full py-3 text-left"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-gray-900">
                    {entry.actorEmail} <span className="font-normal text-gray-500">— {actionLabel(entry.action)}</span>
                  </p>
                  <span className="shrink-0 text-xs text-gray-400">{formatDateTime(entry.createdAt)}</span>
                </div>
                {entry.targetLabel && (
                  <p className="mt-0.5 truncate text-xs text-gray-500">Sobre: {entry.targetLabel}</p>
                )}
              </button>
              {expandedId === entry.id && <MetadataDetail metadata={entry.metadata} />}
            </Card>
          ))}
        </div>

        {total > 0 && (
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => load(page - 1)}
              disabled={page <= 1}
              className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200 disabled:opacity-40"
            >
              ← Anterior
            </button>
            <span className="text-sm text-gray-500">
              Página {page} de {Math.max(1, Math.ceil(total / PAGE_SIZE))}
            </span>
            <button
              type="button"
              onClick={() => load(page + 1)}
              disabled={!hasMore}
              className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200 disabled:opacity-40"
            >
              Siguiente →
            </button>
          </div>
        )}
      </main>
    </AdminShell>
  )
}
