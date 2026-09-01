import { useEffect, useState } from 'react'
import { AdminShell } from '../../components/admin/AdminShell'
import { Badge, Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'
import type { Report, ReportsResponse } from '../../types'

type Filter = 'PENDING' | 'ALL'

export function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [filter, setFilter] = useState<Filter>('PENDING')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  function load(nextPage = 1) {
    setIsLoading(true)
    setError(null)
    api
      .get<ReportsResponse>('/admin/reports', { params: { page: nextPage } })
      .then((res) => {
        setReports((current) => (nextPage === 1 ? res.data.items : [...current, ...res.data.items]))
        setHasMore(res.data.hasMore)
        setPage(nextPage)
      })
      // Sin esto, un fallo de red dejaba isLoading en false con reports sin
      // tocar — en la primera carga eso se veía igual que "no hay reportes".
      .catch(() => setError('No se pudieron cargar los reportes.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  async function resolveReport(id: string) {
    setBusyId(id)
    setError(null)
    try {
      await api.post(`/admin/reports/${id}/resolve`)
      setReports((current) =>
        current.map((report) => (report.id === id ? { ...report, status: 'REVIEWED' } : report)),
      )
    } catch {
      setError('No se pudo marcar el reporte como revisado.')
    } finally {
      setBusyId(null)
    }
  }

  async function setSuspended(userId: string, suspend: boolean) {
    // Suspender deja a alguien sin poder entrar: se confirma, igual que antes.
    // Reactivar no necesita confirmación, no hay nada que perder.
    if (suspend && !window.confirm('¿Suspender esta cuenta? El usuario no podrá volver a iniciar sesión.')) {
      return
    }
    setBusyId(userId)
    setError(null)
    try {
      await api.post(`/admin/users/${userId}/${suspend ? 'suspend' : 'unsuspend'}`)
      setReports((current) =>
        current.map((report) =>
          report.targetUser.id === userId
            ? {
                ...report,
                targetUser: {
                  ...report.targetUser,
                  suspendedAt: suspend ? new Date().toISOString() : null,
                },
              }
            : report,
        ),
      )
    } catch {
      setError(`No se pudo ${suspend ? 'suspender' : 'reactivar'} la cuenta.`)
    } finally {
      setBusyId(null)
    }
  }

  // El filtro es del lado del cliente sobre lo ya cargado: el endpoint pagina
  // sin filtrar por estado, y traer todo para contar sería peor.
  const visible = filter === 'PENDING' ? reports.filter((r) => r.status === 'PENDING') : reports
  const pendingCount = reports.filter((r) => r.status === 'PENDING').length

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-4xl px-5 py-7">
        <PageHeader
          title="Reportes"
          description="Denuncias enviadas por usuarios. Revisar un reporte no suspende la cuenta: son dos acciones distintas."
          actions={
            <div className="flex rounded-lg border border-gray-300 p-0.5">
              {(
                [
                  ['PENDING', `Pendientes${pendingCount ? ` (${pendingCount})` : ''}`],
                  ['ALL', 'Todos'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                    filter === value ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        />

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        <div className="mt-6">
          <Card>
            {isLoading && reports.length === 0 && (
              <p className="py-6 text-center text-sm text-gray-500">Cargando reportes...</p>
            )}

            {!isLoading && !error && visible.length === 0 && (
              <EmptyState
                icon={filter === 'PENDING' ? '✅' : '📭'}
                title={filter === 'PENDING' ? 'No hay reportes pendientes' : 'No hay reportes'}
                hint={
                  filter === 'PENDING'
                    ? 'Todo lo que han denunciado los usuarios ya está revisado.'
                    : 'Cuando alguien denuncie un perfil o una conversación, aparecerá acá.'
                }
              />
            )}

            {visible.length > 0 && (
              <ul className="-mx-5 -my-4 divide-y divide-gray-100">
                {visible.map((report) => {
                  const isSuspended = Boolean(report.targetUser.suspendedAt)
                  const isBusy = busyId === report.id || busyId === report.targetUser.id
                  return (
                    <li key={report.id} className="flex flex-col gap-2 px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm text-gray-900">
                          <span className="font-semibold">{report.targetUser.email}</span>
                          <span className="text-gray-500"> · reportado por {report.reporter.email}</span>
                        </p>
                        <div className="flex shrink-0 gap-1.5">
                          {isSuspended && <Badge tone="muted">Suspendida</Badge>}
                          <Badge tone={report.status === 'PENDING' ? 'pending' : 'done'}>
                            {report.status === 'PENDING' ? 'Pendiente' : 'Revisado'}
                          </Badge>
                        </div>
                      </div>

                      <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
                        {report.reason}
                      </p>

                      <div className="flex flex-wrap gap-3">
                        {report.status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void resolveReport(report.id)}
                            className="text-sm font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
                          >
                            Marcar revisado
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void setSuspended(report.targetUser.id, !isSuspended)}
                          className={`text-sm font-semibold disabled:opacity-50 ${
                            isSuspended
                              ? 'text-emerald-600 hover:text-emerald-700'
                              : 'text-red-600 hover:text-red-700'
                          }`}
                        >
                          {isSuspended ? 'Reactivar cuenta' : 'Suspender cuenta'}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          {hasMore && (
            <button
              type="button"
              onClick={() => load(page + 1)}
              disabled={isLoading}
              className="mt-4 w-full rounded-lg border border-gray-300 bg-white py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              {isLoading ? 'Cargando...' : 'Cargar más reportes'}
            </button>
          )}
        </div>
      </main>
    </AdminShell>
  )
}
