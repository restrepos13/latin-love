import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../stores/authStore'
import { resolvePostAuthPath } from '../lib/postAuthRedirect'
import { BrandMark } from '../components/BrandMark'
import { OtpInputs } from '../components/OtpInputs'

type Step = 'email' | 'reset'

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const requestPasswordReset = useAuthStore((state) => state.requestPasswordReset)
  const resetPassword = useAuthStore((state) => state.resetPassword)

  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [devResetCode, setDevResetCode] = useState<string | null>(null)

  async function handleRequestSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const result = await requestPasswordReset(email)
      setDevResetCode(result.devResetCode ?? null)
      setStep('reset')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo enviar el código. Intenta de nuevo.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResetSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      await resetPassword(email, otpDigits.join(''), password)
      navigate(await resolvePostAuthPath())
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'Código inválido o vencido. Intenta de nuevo.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Link to="/">
            <BrandMark className="text-4xl" />
          </Link>
        </div>

        <div className="mt-8 rounded-2xl border border-brand-100 bg-white p-8 shadow-xl shadow-brand-200/40">
          {step === 'email' ? (
            <>
              <p className="text-center text-gray-500">¿Olvidaste tu contraseña?</p>
              <p className="mt-1 text-center text-sm text-gray-400">
                Escribe tu correo y te enviamos un código para restablecerla.
              </p>

              <form onSubmit={handleRequestSubmit} className="mt-6 flex flex-col gap-4">
                <input
                  type="email"
                  required
                  placeholder="Correo electrónico"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
                />
                {error && <p className="text-sm text-red-500">{error}</p>}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-brand-600 px-4 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Enviando...' : 'Enviar código'}
                </button>
              </form>
            </>
          ) : (
            <>
              <p className="text-center text-gray-500">Revisa tu correo</p>
              <p className="mt-1 text-center text-sm text-gray-400">
                Ingresa el código de 6 dígitos y elige tu nueva contraseña.
              </p>

              <form onSubmit={handleResetSubmit} className="mt-6 flex flex-col gap-4">
                <OtpInputs digits={otpDigits} onChange={setOtpDigits} />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Nueva contraseña"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
                />
                {error && <p className="text-sm text-red-500">{error}</p>}
                <button
                  type="submit"
                  disabled={isSubmitting || otpDigits.some((digit) => !digit)}
                  className="rounded-lg bg-brand-600 px-4 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Guardando...' : 'Restablecer contraseña'}
                </button>
              </form>

              {devResetCode && (
                <div className="mx-auto mt-4 max-w-sm rounded-lg border border-dashed border-gray-300 p-3 text-left">
                  <p className="text-xs text-gray-400">
                    (Solo desarrollo) No hay proveedor de correo configurado — tu código es{' '}
                    <strong>{devResetCode}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setOtpDigits(devResetCode.split(''))}
                    className="mt-2 inline-block rounded-lg bg-gray-800 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-900"
                  >
                    Autocompletar (dev)
                  </button>
                </div>
              )}
            </>
          )}

          <p className="mt-6 text-center text-sm text-gray-500">
            <Link to="/login" className="font-semibold text-brand-600">
              Volver a iniciar sesión
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
