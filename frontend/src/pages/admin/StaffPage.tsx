import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AdminShell } from '../../components/admin/AdminShell'
import { api } from '../../lib/api'
import { useAuthStore } from '../../stores/authStore'
import type { StaffListResponse, StaffMember, StaffInviteSummary, StaffRole } from '../../types'

const ROLE_LABEL: Record<StaffRole, string> = { USER: 'Sin acceso', ADMIN: 'ADMIN', DEV: 'DEV' }
const ROLE_BADGE: Record<StaffRole, string> = {
  USER: 'bg-gray-100 text-gray-500',
  ADMIN: 'bg-blue-100 text-blue-700',
  DEV: 'bg-brand-100 text-brand-700',
}

export function StaffPage() {
  const currentUserId = useAuthStore((state) => state.user?.id)

  const [staff, setStaff] = useState<StaffMember[]>([])
  const [invites, setInvites] = useState<StaffInviteSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'ADMIN' | 'DEV'>('ADMIN')
  const [isInviting, setIsInviting] = useState(false)

  function load() {
    setIsLoading(true)
    setError(null)
    api
      .get<StaffListResponse>('/admin/staff')
      .then((res) => {
        setStaff(res.data.staff)
        setInvites(res.data.invites)
      })
      .catch(() => setError('No se pudo cargar el equipo.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  function extractError(err: unknown, fallback: string): string {
    const message = isAxiosError(err) ? err.response?.data?.message : undefined
    return typeof message === 'string' ? message : fallback
  }

  async function handleInvite(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    setIsInviting(true)
    try {
      const { data } = await api.post<{ type: 'invited' | 'role_updated'; email: string; emailSent: boolean }>(
        '/admin/staff/invite',
        { email: inviteEmail.trim(), role: inviteRole }
      )
      setInviteEmail('')
      if (data.type === 'role_updated') {
        setNotice(
          `${data.email} ya tenía cuenta — se le subió el rol directo${data.emailSent ? ' y se le avisó por correo.' : '.'}`
        )
      } else {
        setNotice(
          `Invitación enviada a ${data.email}${data.emailSent ? ' por correo.' : ' — Resend no está configurado, revisa los logs del servidor para el link.'}`
        )
      }
      load()
    } catch (err) {
      setError(extractError(err, 'No se pudo invitar a esta persona.'))
    } finally {
      setIsInviting(false)
    }
  }

  async function changeRole(member: StaffMember, role: StaffRole) {
    if (role === member.role) return
    if (!window.confirm(`¿Cambiar el acceso de ${member.email} a "${ROLE_LABEL[role]}"?`)) return
    setError(null)
    try {
      await api.patch(`/admin/staff/${member.id}/role`, { role })
      load()
    } catch (err) {
      setError(extractError(err, 'No se pudo cambiar el rol.'))
    }
  }

  async function deleteMember(member: StaffMember) {
    if (!window.confirm(`¿Eliminar la cuenta de ${member.email} por completo? No se puede deshacer.`)) return
    setError(null)
    try {
      await api.delete(`/admin/staff/${member.id}`)
      setStaff((current) => current.filter((s) => s.id !== member.id))
    } catch (err) {
      setError(extractError(err, 'No se pudo eliminar la cuenta.'))
    }
  }

  async function revokeInvite(invite: StaffInviteSummary) {
    if (!window.confirm(`¿Revocar la invitación a ${invite.email}?`)) return
    setError(null)
    try {
      await api.delete(`/admin/staff/invites/${invite.id}`)
      setInvites((current) => current.filter((i) => i.id !== invite.id))
    } catch {
      setError('No se pudo revocar la invitación.')
    }
  }

  async function resetTwoFactor(member: StaffMember) {
    if (
      !window.confirm(
        `¿Restablecer el 2FA de ${member.email}? Tendrá que activarlo de nuevo desde cero la próxima vez que entre.`
      )
    )
      return
    setError(null)
    try {
      await api.post(`/admin/staff/${member.id}/reset-2fa`)
      load()
    } catch (err) {
      setError(extractError(err, 'No se pudo restablecer el 2FA.'))
    }
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold text-brand-600">Cuentas de equipo</h1>
        <p className="mt-1 text-sm text-gray-500">
          Quién tiene acceso al panel interno, con qué rol. Solo cuentas DEV pueden invitar, cambiar
          roles o eliminar cuentas desde acá.
        </p>

        <form onSubmit={handleInvite} className="mt-6 flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow-sm">
          <label className="flex-1 min-w-[220px] text-sm">
            <span className="mb-1 block font-medium text-gray-700">Correo</span>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="nombre@ejemplo.com"
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Rol</span>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'ADMIN' | 'DEV')}
              className="rounded-lg border border-gray-300 px-3 py-2"
            >
              <option value="ADMIN">ADMIN</option>
              <option value="DEV">DEV</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={isInviting}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {isInviting ? 'Invitando...' : 'Invitar'}
          </button>
          <p className="w-full text-xs text-gray-400">
            Si el correo ya tiene cuenta en Latin Love, se le sube el rol directo — si no, se le manda
            un correo con un link para que configure su contraseña.
          </p>
        </form>

        {notice && (
          <div className="mt-4 flex items-start justify-between gap-3 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
            <p>{notice}</p>
            <button type="button" onClick={() => setNotice(null)} className="shrink-0 text-green-700 hover:text-green-900">
              ✕
            </button>
          </div>
        )}
        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {isLoading && <p className="mt-4 text-gray-500">Cargando...</p>}

        {!isLoading && invites.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-gray-500">Invitaciones pendientes</h2>
            <ul className="mt-2 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
              {invites.map((invite) => {
                const isExpired = new Date(invite.expiresAt) < new Date()
                return (
                  <li key={invite.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-800">{invite.email}</p>
                      <p className="text-xs text-gray-400">
                        {ROLE_LABEL[invite.role]} · {isExpired ? 'vencida' : `vence ${new Date(invite.expiresAt).toLocaleDateString()}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => revokeInvite(invite)}
                      className="shrink-0 text-xs font-semibold text-gray-400 hover:text-red-600"
                    >
                      Revocar
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {!isLoading && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-gray-500">Equipo actual ({staff.length})</h2>
            {staff.length === 0 ? (
              <p className="mt-2 rounded-xl bg-white px-4 py-6 text-center text-sm text-gray-400 shadow-sm">
                No hay cuentas de equipo todavía.
              </p>
            ) : (
            <ul className="mt-2 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
              {staff.map((member) => {
                const isSelf = member.id === currentUserId
                return (
                  <li key={member.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-gray-800">{member.name ?? member.email}</p>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${ROLE_BADGE[member.role]}`}>
                          {ROLE_LABEL[member.role]}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                            member.twoFactorEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {member.twoFactorEnabled ? '2FA activo' : '2FA no activo'}
                        </span>
                        {isSelf && <span className="shrink-0 text-xs text-gray-400">(tú)</span>}
                      </div>
                      {member.name && <p className="truncate text-xs text-gray-400">{member.email}</p>}
                    </div>
                    {!isSelf && (
                      <div className="flex shrink-0 items-center gap-3">
                        <select
                          value={member.role}
                          onChange={(e) => changeRole(member, e.target.value as StaffRole)}
                          className="rounded-lg border border-gray-300 px-2 py-1 text-xs"
                        >
                          <option value="USER">Sin acceso</option>
                          <option value="ADMIN">ADMIN</option>
                          <option value="DEV">DEV</option>
                        </select>
                        {member.twoFactorEnabled && (
                          <button
                            type="button"
                            onClick={() => resetTwoFactor(member)}
                            className="text-xs font-semibold text-gray-400 hover:text-amber-600"
                          >
                            Restablecer 2FA
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteMember(member)}
                          className="text-xs font-semibold text-gray-400 hover:text-red-600"
                        >
                          Eliminar
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            )}
          </div>
        )}
      </main>
    </AdminShell>
  )
}
