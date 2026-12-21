import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../stores/authStore'

// Solo se llega acá tocando 5 veces el logo en /login (ver LoginPage.tsx) — no hay ningún
// link público hacia esta ruta. Deliberadamente NO usa la marca/paleta rosa del dating app:
// la separación visual es parte del pedido, no solo la ruta oculta.
export function StaffLoginPage() {
  const navigate = useNavigate()
  const staffLogin = useAuthStore((state) => state.staffLogin)
  const staffLoginVerify2FA = useAuthStore((state) => state.staffLoginVerify2FA)
  const fetchMe = useAuthStore((state) => state.fetchMe)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // pendingToken vive en estado local del componente a propósito, no en el
  // store persistido — no es una sesión real todavía, solo prueba que ya se
  // pasó por contraseña para ESTE intento de login puntual.
  const [pendingToken, setPendingToken] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const [setupRequired, setSetupRequired] = useState(false)

  function mapLoginError(err: unknown): string {
    // El backend manda estos mensajes en inglés para logs, no para
    // mostrárselos a la persona — de ahí el mapeo explícito en vez de
    // reenviar `message` tal cual.
    const message = isAxiosError(err) ? err.response?.data?.message : undefined
    if (message === 'Account suspended') return 'Esta cuenta está suspendida.'
    if (typeof message === 'string' && message.startsWith('Too many failed attempts')) {
      return 'Demasiados intentos fallidos. Intenta de nuevo en unos minutos.'
    }
    return 'Credenciales incorrectas.'
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const result = await staffLogin(email, password)
      if (result.setupRequired) {
        setSetupRequired(true)
        return
      }
      if (result.requires2FA && result.pendingToken) {
        setPendingToken(result.pendingToken)
        return
      }
      await fetchMe()
      navigate('/admin')
    } catch (err) {
      setError(mapLoginError(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleVerifyCode(event: FormEvent) {
    event.preventDefault()
    if (!pendingToken) return
    setError(null)
    setIsVerifying(true)
    try {
      await staffLoginVerify2FA(pendingToken, code.trim())
      await fetchMe()
      navigate('/admin')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      if (typeof message === 'string' && message.startsWith('Too many failed attempts')) {
        setError('Demasiados intentos fallidos. Espera unos minutos.')
      } else {
        setError('Código incorrecto.')
      }
    } finally {
      setIsVerifying(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-slate-800 p-8">
        <p className="text-center text-xs font-semibold tracking-widest text-slate-500 uppercase">
          Latin-love.com
        </p>
        <h1 className="mt-1 text-center text-xl font-bold text-slate-100">Acceso administrativo</h1>

        {setupRequired ? (
          <div className="mt-6 flex flex-col gap-3 text-sm text-slate-300">
            <p>
              Tu contraseña es correcta, pero esta cuenta todavía no tiene la verificación en dos
              pasos activada, y ahora es obligatoria para entrar al panel.
            </p>
            <p className="text-slate-400">
              Pídele a alguien del equipo con acceso DEV que te ayude a activarla, o contacta al
              equipo técnico.
            </p>
          </div>
        ) : pendingToken ? (
          <form onSubmit={handleVerifyCode} className="mt-6 flex flex-col gap-4">
            <p className="text-sm text-slate-400">
              Ingresa el código de tu app de autenticación, o uno de tus códigos de respaldo.
            </p>
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              required
              placeholder="Código"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="rounded-lg border border-slate-600 bg-slate-900 px-4 py-2 text-center text-lg tracking-widest text-slate-100 placeholder:text-slate-500 focus:border-slate-400 focus:outline-none"
            />

            {error && <p className="text-sm text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={isVerifying || code.trim().length < 6}
              className="rounded-lg bg-slate-100 px-4 py-2 font-semibold text-slate-900 hover:bg-white disabled:opacity-60"
            >
              {isVerifying ? 'Verificando...' : 'Confirmar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingToken(null)
                setCode('')
                setError(null)
              }}
              className="text-xs text-slate-500 hover:text-slate-300"
            >
              Volver
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <input
              type="email"
              required
              placeholder="Correo"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="rounded-lg border border-slate-600 bg-slate-900 px-4 py-2 text-slate-100 placeholder:text-slate-500 focus:border-slate-400 focus:outline-none"
            />
            <input
              type="password"
              required
              placeholder="Contraseña"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="rounded-lg border border-slate-600 bg-slate-900 px-4 py-2 text-slate-100 placeholder:text-slate-500 focus:border-slate-400 focus:outline-none"
            />

            {error && <p className="text-sm text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-slate-100 px-4 py-2 font-semibold text-slate-900 hover:bg-white disabled:opacity-60"
            >
              {isSubmitting ? 'Verificando...' : 'Entrar'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
