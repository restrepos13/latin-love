import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import { isAxiosError } from 'axios'

export function RegisterPage() {
  const register = useAuthStore((state) => state.register)
  const resendVerification = useAuthStore((state) => state.resendVerification)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [devVerificationUrl, setDevVerificationUrl] = useState<string | null>(null)
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const [resendStatus, setResendStatus] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const result = await register(email, password)
      setRegisteredEmail(result.email)
      setDevVerificationUrl(result.devVerificationUrl ?? null)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo crear la cuenta. Intenta de nuevo.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResend() {
    if (!registeredEmail) return
    setResendStatus(null)
    await resendVerification(registeredEmail)
    setResendStatus('Correo reenviado.')
  }

  if (registeredEmail) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4">
        <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-lg">
          <h1 className="text-2xl font-extrabold text-brand-600">Revisa tu correo</h1>
          <p className="mt-3 text-gray-600">
            Enviamos un enlace de verificación a <strong>{registeredEmail}</strong>. Ábrelo para
            activar tu cuenta.
          </p>

          {devVerificationUrl && (
            <div className="mt-6 rounded-lg border border-dashed border-gray-300 p-3">
              <p className="text-xs text-gray-400">
                (Solo desarrollo) No hay servidor de correo configurado — usa este botón para
                simular el clic en el enlace del correo:
              </p>
              <a
                href={devVerificationUrl}
                className="mt-2 inline-block rounded-lg bg-gray-800 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-900"
              >
                Verificar ahora (dev)
              </a>
            </div>
          )}

          <button
            type="button"
            onClick={handleResend}
            className="mt-6 text-sm font-semibold text-brand-600"
          >
            Reenviar correo
          </button>
          {resendStatus && <p className="mt-2 text-sm text-gray-500">{resendStatus}</p>}

          <p className="mt-6 text-sm text-gray-500">
            <Link to="/login" className="font-semibold text-brand-600">
              Ir a iniciar sesión
            </Link>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-center text-3xl font-extrabold text-brand-600">Latin Love</h1>
        <p className="mt-1 text-center text-gray-500">Crea tu cuenta</p>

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
            minLength={8}
            placeholder="Contraseña"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
          />

          {error && <p className="text-sm text-red-500">{error}</p>}

          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-brand-500 px-4 py-2 font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
          >
            {isSubmitting ? 'Creando cuenta...' : 'Registrarme'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-500">
          ¿Ya tienes cuenta?{' '}
          <Link to="/login" className="font-semibold text-brand-600">
            Inicia sesión
          </Link>
        </p>
      </div>
    </div>
  )
}
