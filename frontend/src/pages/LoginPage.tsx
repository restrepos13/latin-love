import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../stores/authStore'
import { API_URL } from '../lib/api'
import { resolvePostAuthPath } from '../lib/postAuthRedirect'
import { BrandMark } from '../components/BrandMark'

const HIDDEN_TAP_COUNT = 5
const HIDDEN_TAP_WINDOW_MS = 3000

export function LoginPage() {
  const navigate = useNavigate()
  const tapCountRef = useRef(0)
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function handleTitleTap() {
    tapCountRef.current += 1

    if (tapTimerRef.current) clearTimeout(tapTimerRef.current)
    tapTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0
    }, HIDDEN_TAP_WINDOW_MS)

    if (tapCountRef.current >= HIDDEN_TAP_COUNT) {
      tapCountRef.current = 0
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current)
      navigate('/staff-login')
    }
  }
  const login = useAuthStore((state) => state.login)
  const resendVerification = useAuthStore((state) => state.resendVerification)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [resendStatus, setResendStatus] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNeedsVerification(false)
    setResendStatus(null)
    setIsSubmitting(true)
    try {
      await login(email, password)
      navigate(await resolvePostAuthPath())
    } catch (err) {
      const code = isAxiosError(err) ? err.response?.data?.code : undefined
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      if (code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true)
        setError('Tu correo aún no está verificado.')
      } else {
        setError(message ?? 'Correo o contraseña incorrectos.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResend() {
    setResendStatus(null)
    await resendVerification(email)
    setResendStatus('Correo reenviado.')
  }

  function handleGoogleLogin() {
    window.location.href = `${API_URL}/auth/google`
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4">
      <div className="w-full max-w-sm">
        <div
          onClick={handleTitleTap}
          className="flex cursor-default justify-center select-none"
        >
          <BrandMark className="text-4xl" />
        </div>

        <div className="mt-8 rounded-2xl border border-brand-100 bg-white p-8 shadow-xl shadow-brand-200/40">
          <p className="text-center text-gray-500">Inicia sesión</p>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <input
              type="email"
              required
              placeholder="Correo electrónico"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
            />
            <input
              type="password"
              required
              placeholder="Contraseña"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
            />
            <Link to="/forgot-password" className="-mt-2 text-right text-sm font-semibold text-brand-600">
              ¿Olvidaste tu contraseña?
            </Link>

            {error && <p className="text-sm text-red-500">{error}</p>}
            {needsVerification && (
              <button
                type="button"
                onClick={handleResend}
                className="text-left text-sm font-semibold text-brand-600"
              >
                Reenviar correo de verificación
              </button>
            )}
            {resendStatus && <p className="text-sm text-gray-500">{resendStatus}</p>}

            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-brand-600 px-4 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSubmitting ? 'Ingresando...' : 'Ingresar'}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-xs text-gray-400">
            <div className="h-px flex-1 bg-gray-200" />
            O
            <div className="h-px flex-1 bg-gray-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            className="w-full rounded-lg border border-gray-300 px-4 py-2 font-semibold text-gray-700 hover:bg-gray-50"
          >
            Continuar con Google
          </button>

          <p className="mt-6 text-center text-sm text-gray-500">
            ¿No tienes cuenta?{' '}
            <Link to="/register" className="font-semibold text-brand-600">
              Regístrate
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
