import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { AdminShell } from '../../components/admin/AdminShell'
import { Badge, Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'

interface AdminUser {
  id: string
  email: string
  role: 'USER' | 'ADMIN' | 'DEV'
  emailVerified: boolean
  phone: string | null
  suspendedAt: string | null
  createdAt: string
  isNpc: boolean
  profile: { name: string; country: string | null; city: string | null } | null
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  return new Date(value).toLocaleDateString()
}

export function UsersPage() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<AdminUser[] | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function search(event: FormEvent) {
    event.preventDefault()
    const q = query.trim()
    if (q.length < 2 || isSearching) return

    setIsSearching(true)
    setError(null)
    setNotice(null)
    try {
      const { data } = await api.get<AdminUser[]>('/admin/users', { params: { q } })
      setResults(data)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo buscar.')
    } finally {
      setIsSearching(false)
    }
  }

  // Cada acción actualiza la fila en memoria en vez de repetir la búsqueda:
  // así el resultado no se reordena bajo el cursor justo después de actuar.
  async function act(user: AdminUser, action: string, patch: Partial<AdminUser>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return

    setBusyId(user.id)
    setError(null)
    setNotice(null)
    try {
      await api.post(`/admin/users/${user.id}/${action}`)
      setResults((current) =>
        current?.map((row) => (row.id === user.id ? { ...row, ...patch } : row)) ?? null,
      )
      setNotice(`Listo: ${user.email}`)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo completar la acción.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-4xl px-5 py-7">
        <PageHeader
          title="Cuentas"
          description="Busca a alguien por su correo o su nombre para revisar el estado de su cuenta y resolver un problema sin tocar la base de datos."
        />

        <form onSubmit={search} className="mt-6 flex flex-wrap gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Correo o nombre..."
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={query.trim().length < 2 || isSearching}
            className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {isSearching ? 'Buscando...' : 'Buscar'}
          </button>
        </form>

        {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {notice && (
          <p className="mt-3 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{notice}</p>
        )}

        <div className="mt-4 flex flex-col gap-3">
          {results === null && (
            <Card>
              <EmptyState
                icon="🔎"
                title="Busca una cuenta"
                hint="Escribe al menos dos caracteres del correo o del nombre."
              />
            </Card>
          )}

          {results?.length === 0 && (
            <Card>
              <EmptyState icon="🫥" title="Ninguna cuenta coincide" hint="Revisa cómo está escrito." />
            </Card>
          )}

          {results?.map((user) => {
            const isBusy = busyId === user.id
            const isSuspended = Boolean(user.suspendedAt)
            return (
              <Card key={user.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-gray-900">
                      {user.profile?.name || user.email}
                    </p>
                    <p className="truncate text-sm text-gray-500">{user.email}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {user.isNpc && <Badge tone="muted">Personaje</Badge>}
                    {isSuspended && <Badge tone="muted">Suspendida</Badge>}
                    <Badge tone={user.emailVerified ? 'done' : 'pending'}>
                      {user.emailVerified ? 'Correo verificado' : 'Correo sin verificar'}
                    </Badge>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-gray-100 pt-3 sm:grid-cols-4">
                  <div>
                    <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                      Teléfono
                    </dt>
                    <dd className="mt-0.5 text-sm text-gray-700">{user.phone ?? 'Sin verificar'}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                      Ubicación
                    </dt>
                    <dd className="mt-0.5 truncate text-sm text-gray-700">
                      {[user.profile?.city, user.profile?.country].filter(Boolean).join(', ') || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                      Registro
                    </dt>
                    <dd className="mt-0.5 text-sm text-gray-700">{formatDate(user.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                      Suspendida
                    </dt>
                    <dd className="mt-0.5 text-sm text-gray-700">{formatDate(user.suspendedAt)}</dd>
                  </div>
                </dl>

                <div className="mt-3 flex flex-wrap gap-3 border-t border-gray-100 pt-3">
                  {!user.emailVerified && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void act(user, 'verify-email', { emailVerified: true })}
                      className="text-sm font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
                    >
                      Verificar correo a mano
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void act(
                        user,
                        'force-logout',
                        {},
                        `¿Cerrar la sesión de ${user.email} en todos sus dispositivos?`,
                      )
                    }
                    className="text-sm font-semibold text-gray-600 hover:text-gray-800 disabled:opacity-50"
                  >
                    Cerrar sesión en todos lados
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void act(
                        user,
                        isSuspended ? 'unsuspend' : 'suspend',
                        { suspendedAt: isSuspended ? null : new Date().toISOString() },
                        isSuspended
                          ? undefined
                          : `¿Suspender a ${user.email}? No podrá volver a iniciar sesión.`,
                      )
                    }
                    className={`text-sm font-semibold disabled:opacity-50 ${
                      isSuspended
                        ? 'text-emerald-600 hover:text-emerald-700'
                        : 'text-red-600 hover:text-red-700'
                    }`}
                  >
                    {isSuspended ? 'Reactivar cuenta' : 'Suspender cuenta'}
                  </button>
                </div>
              </Card>
            )
          })}
        </div>
      </main>
    </AdminShell>
  )
}
