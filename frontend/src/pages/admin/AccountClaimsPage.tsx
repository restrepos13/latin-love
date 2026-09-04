import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AdminShell } from '../../components/admin/AdminShell'
import { Badge, Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'
import type { AccountClaim, AccountClaimStatus } from '../../types'

const TABS: { label: string; value: AccountClaimStatus }[] = [
  { label: 'Pendientes', value: 'PENDING' },
  { label: 'Aceptadas', value: 'ACCEPTED' },
  { label: 'Rechazadas', value: 'REJECTED' },
]

const STATUS_BADGE: Record<AccountClaimStatus, { tone: 'pending' | 'done' | 'muted'; label: string }> = {
  PENDING: { tone: 'pending', label: 'Pendiente' },
  ACCEPTED: { tone: 'done', label: 'Aceptada' },
  REJECTED: { tone: 'muted', label: 'Rechazada' },
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

export function AccountClaimsPage() {
  const [tab, setTab] = useState<AccountClaimStatus>('PENDING')
  const [claims, setClaims] = useState<AccountClaim[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [reasonById, setReasonById] = useState<Record<string, string>>({})
  const [suggestingId, setSuggestingId] = useState<string | null>(null)

  function load() {
    setIsLoading(true)
    setError(null)
    api
      .get<AccountClaim[]>('/admin/account-claims', { params: { status: tab } })
      .then((res) => setClaims(res.data))
      .catch(() => setError('No se pudieron cargar las reclamaciones.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [tab])

  async function accept(claim: AccountClaim) {
    if (!window.confirm(`¿Restaurar la cuenta de ${claim.email}? Recupera acceso total de inmediato.`)) return
    setBusyId(claim.id)
    setError(null)
    try {
      await api.post(`/admin/account-claims/${claim.id}/accept`)
      load()
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo aceptar la reclamación.')
    } finally {
      setBusyId(null)
    }
  }

  async function reject(claim: AccountClaim) {
    const reason = (reasonById[claim.id] ?? '').trim()
    if (!reason) {
      setError('Escribe un motivo antes de rechazar.')
      return
    }
    if (!window.confirm(`¿Rechazar y borrar para siempre la cuenta de ${claim.email}? No hay vuelta atrás.`)) return
    setBusyId(claim.id)
    setError(null)
    try {
      await api.post(`/admin/account-claims/${claim.id}/reject`, { reason })
      load()
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo rechazar la reclamación.')
    } finally {
      setBusyId(null)
    }
  }

  async function suggestReply(claim: AccountClaim) {
    setSuggestingId(claim.id)
    setError(null)
    try {
      const { data } = await api.post<{ suggestion: string }>(`/admin/account-claims/${claim.id}/suggest-reply`)
      setReasonById((current) => ({ ...current, [claim.id]: data.suggestion }))
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo generar una sugerencia.')
    } finally {
      setSuggestingId(null)
    }
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-3xl px-5 py-7">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <PageHeader
          title="Reclamaciones de cuenta"
          description="Cuando alguien reclama una cuenta que un admin/dev eliminó, aparece acá — tiene 30 días desde el borrado antes de perderse para siempre."
        />

        <div className="mt-4 flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTab(t.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                tab === t.value ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 shadow-sm hover:bg-gray-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        <div className="mt-4 flex flex-col gap-3">
          {isLoading && <p className="text-sm text-gray-500">Cargando...</p>}
          {!isLoading && claims.length === 0 && (
            <Card>
              <EmptyState icon="📭" title="Nada por acá" />
            </Card>
          )}

          {claims.map((claim) => {
            const isBusy = busyId === claim.id
            return (
              <Card key={claim.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-gray-900">{claim.name}</p>
                    <p className="truncate text-sm text-gray-500">{claim.email}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {!claim.userId && <Badge tone="muted">Sin cuenta ligada</Badge>}
                    <Badge tone={STATUS_BADGE[claim.status].tone}>{STATUS_BADGE[claim.status].label}</Badge>
                  </div>
                </div>

                <p className="mt-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">{claim.message}</p>
                <p className="mt-1 text-xs text-gray-400">{formatDateTime(claim.createdAt)}</p>

                {claim.status === 'PENDING' && (
                  <div className="mt-3 flex flex-col gap-2 border-t border-gray-100 pt-3">
                    <textarea
                      value={reasonById[claim.id] ?? ''}
                      onChange={(event) => setReasonById((current) => ({ ...current, [claim.id]: event.target.value }))}
                      placeholder="Motivo si vas a rechazar (también se usa como texto de la sugerencia de IA)"
                      rows={3}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={suggestingId === claim.id}
                        onClick={() => void suggestReply(claim)}
                        className="text-sm font-semibold text-gray-600 hover:text-gray-800 disabled:opacity-50"
                      >
                        {suggestingId === claim.id ? 'Pensando...' : '✨ Sugerir respuesta con IA'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void accept(claim)}
                        className="text-sm font-semibold text-emerald-600 hover:text-emerald-700 disabled:opacity-50"
                      >
                        Aceptar y restaurar cuenta
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void reject(claim)}
                        className="text-sm font-semibold text-red-600 hover:text-red-700 disabled:opacity-50"
                      >
                        Rechazar y borrar para siempre
                      </button>
                    </div>
                  </div>
                )}

                {claim.status === 'REJECTED' && claim.rejectionReason && (
                  <p className="mt-2 border-t border-gray-100 pt-2 text-xs text-gray-500">
                    <strong>Motivo:</strong> {claim.rejectionReason}
                  </p>
                )}
              </Card>
            )
          })}
        </div>
      </main>
    </AdminShell>
  )
}
