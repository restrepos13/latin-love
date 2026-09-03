import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import { resolvePostAuthPath } from '../lib/postAuthRedirect'

const ROLE_LABEL: Record<string, string> = { ADMIN: 'ADMIN', DEV: 'DEV' }

type LoadState =
  | { status: 'loading' }
  | { status: 'invalid' }
  | { status: 'ready'; email: string; role: string }

function ChecklistItem({ met, label }: { met: boolean; label: string }) {
  return (
    <li className={`flex items-center gap-2 text-xs ${met ? 'text-emerald-600' : 'text-gray-400'}`}>
      <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
        {met ? (
          <path d="M4 10.5l3.5 3.5L16 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <circle cx="10" cy="10" r="3" fill="currentColor" />
        )}
      </svg>
      {label}
    </li>
  )
}

export function AcceptStaffInvitePage() {
  const { token } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const acceptStaffInvite = useAuthStore((state) => state.acceptStaffInvite)

  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!token) {
      setState({ status: 'invalid' })
      return
    }
    api
      .get<{ email: string; role: string }>(`/auth/staff-invite/${token}`)
      .then((res) => setState({ status: 'ready', email: res.data.email, role: res.data.role }))
      .catch(() => setState({ status: 'invalid' }))
  }, [token])

  const requirements = useMemo(
    () => ({
      length: password.length >= 8,
      uppercase: /[A-Z]/.test(password),
      number: /[0-9]/.test(password),
    }),
    [password],
  )
  const passwordsMatch = password.length > 0 && password === confirmPassword
  const canSubmit = requirements.length && requirements.uppercase && requirements.number && passwordsMatch

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!token || !canSubmit) return
    setError(null)
    setIsSubmitting(true)
    try {
      await acceptStaffInvite(token, password)
      navigate(await resolvePostAuthPath())
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo activar la cuenta. El link puede haber vencido.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-lg">
        {state.status === 'loading' && <p className="text-center text-gray-500">Cargando invitación...</p>}

        {state.status === 'invalid' && (
          <div className="text-center">
            <h1 className="text-2xl font-extrabold text-brand-600">Invitación no válida</h1>
            <p className="mt-3 text-gray-600">
              Este link ya venció, ya fue usado, o fue revocado. Pide a un DEV que te invite de nuevo.
            </p>
            <Link to="/login" className="mt-6 inline-block rounded-lg bg-brand-500 px-4 py-2 font-semibold text-white hover:bg-brand-600">
              Ir a iniciar sesión
            </Link>
          </div>
        )}

        {state.status === 'ready' && (
          <>
            <h1 className="text-2xl font-extrabold text-brand-600">Activa tu cuenta</h1>
            <p className="mt-2 text-sm text-gray-500">
              Te invitaron a Latin Love como <strong>{ROLE_LABEL[state.role] ?? state.role}</strong> con el correo{' '}
              <strong>{state.email}</strong>. Elige una contraseña para entrar.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">Contraseña</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:border-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">Confirmar contraseña</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:border-brand-500 focus:outline-none"
                />
                {confirmPassword.length > 0 && !passwordsMatch && (
                  <p className="mt-1 text-xs text-red-500">Las contraseñas no coinciden.</p>
                )}
              </div>

              <ul className="flex flex-col gap-1">
                <ChecklistItem met={requirements.length} label="Al menos 8 caracteres" />
                <ChecklistItem met={requirements.uppercase} label="Una letra mayúscula" />
                <ChecklistItem met={requirements.number} label="Un número" />
              </ul>

              {error && <p className="text-sm text-red-500">{error}</p>}

              <button
                type="submit"
                disabled={isSubmitting || !canSubmit}
                className="mt-2 rounded-lg bg-brand-700 px-4 py-3 font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
              >
                {isSubmitting ? 'Activando...' : 'Activar cuenta y entrar'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
