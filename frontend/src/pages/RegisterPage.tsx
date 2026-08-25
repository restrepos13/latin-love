import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../stores/authStore'
import { API_URL } from '../lib/api'
import { PhotoPlaceholder } from '../components/PhotoPlaceholder'

type Step = 'age' | 'underage' | 'choose' | 'email' | 'sent'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z"
      />
      <path fill="#FBBC05" d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8l3-2.3z" />
      <path
        fill="#EA4335"
        d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z"
      />
    </svg>
  )
}

interface ChatBubble {
  side: 'left' | 'right'
  text: string
  time: string
  read?: boolean
}

const BUBBLES: ChatBubble[] = [
  { side: 'left', text: 'Hola, ¿cómo estuvo tu día?', time: '10:30 PM' },
  { side: 'right', text: '¡Hola! Muy bien 😊 ¿Y el tuyo?', time: '10:32 PM', read: true },
  { side: 'left', text: 'Increíble, acá viendo las pirámides ✨ Son impresionantes', time: '10:35 PM' },
  { side: 'right', text: '¡Qué lindo! Yo aquí disfrutando de mi ciudad 🌸', time: '10:37 PM', read: true },
]

function FloatingBubble({ side, text, time, read }: ChatBubble) {
  return (
    <div className={`flex items-end gap-2 ${side === 'right' ? 'flex-row-reverse' : ''}`}>
      <PhotoPlaceholder
        tone={side === 'left' ? 'slate' : 'brand'}
        className="h-8 w-8 shrink-0 rounded-full shadow ring-2 ring-white"
      />
      <div
        className={`max-w-[220px] rounded-2xl px-3 py-2 text-sm shadow-lg ${
          side === 'right' ? 'bg-brand-50 text-gray-900' : 'bg-white text-gray-900'
        }`}
      >
        <p>{text}</p>
        <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-gray-400">
          {time}
          {read && <span className="text-brand-500">✓✓</span>}
        </p>
      </div>
    </div>
  )
}

function BrandMark() {
  return (
    <div className="flex items-center gap-2">
      <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 20.2S3 14.6 3 8.6A5 5 0 0 1 12 5a5 5 0 0 1 9 3.6c0 6-9 11.6-9 11.6z"
          className="fill-brand-600"
        />
      </svg>
      <span className="text-lg font-extrabold tracking-tight text-gray-900">Latin-love.com</span>
    </div>
  )
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!domain) return email
  const visible = local.slice(0, Math.min(local.length, 9))
  return `${visible}${'*'.repeat(8)}@${domain}`
}

function OtpInputs({ digits, onChange }: { digits: string[]; onChange: (digits: string[]) => void }) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  function handleDigitChange(index: number, value: string) {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...digits]
    next[index] = digit
    onChange(next)
    if (digit && index < digits.length - 1) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  return (
    <div className="mx-auto flex max-w-sm justify-between gap-2">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el
          }}
          value={digit}
          onChange={(event) => handleDigitChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          inputMode="numeric"
          maxLength={1}
          className="h-14 w-12 rounded-lg border border-gray-300 text-center text-xl font-bold text-gray-900 focus:border-brand-500 focus:outline-none"
        />
      ))}
    </div>
  )
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Volver"
      className="mt-8 flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
    >
      ←
    </button>
  )
}

export function RegisterPage() {
  const navigate = useNavigate()
  const register = useAuthStore((state) => state.register)
  const resendVerification = useAuthStore((state) => state.resendVerification)

  const [step, setStep] = useState<Step>('age')
  const [phoneNotice, setPhoneNotice] = useState(false)
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [otpNotice, setOtpNotice] = useState(false)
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
      setStep('sent')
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

  function handleGoogle() {
    window.location.href = `${API_URL}/auth/google`
  }

  function goBack() {
    if (step === 'age') navigate('/')
    else if (step === 'underage') setStep('age')
    else if (step === 'choose') setStep('age')
    else if (step === 'email') setStep('choose')
    else setStep('choose')
  }

  if (step === 'age' || step === 'underage' || step === 'sent') {
    return (
      <div className="min-h-screen bg-white px-8 py-8 sm:px-14">
        <Link to="/">
          <BrandMark />
        </Link>
        <BackButton onClick={goBack} />

        <div className="mx-auto mt-16 max-w-2xl text-center">
          {step === 'sent' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                Verifiquemos tu cuenta.
              </h1>
              <p className="mt-6 text-gray-700">Enviamos un código de 6 dígitos para</p>
              <p className="mt-1 text-xl font-bold text-gray-900">
                {registeredEmail ? maskEmail(registeredEmail) : ''}
              </p>

              <div className="mt-8">
                <OtpInputs digits={otpDigits} onChange={setOtpDigits} />
              </div>

              <div className="mx-auto mt-8 flex max-w-sm flex-col gap-3">
                <button
                  type="button"
                  onClick={() => setOtpNotice(true)}
                  className="rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700"
                >
                  Continuar
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  className="rounded-lg bg-brand-900 px-4 py-3 font-semibold text-white hover:bg-brand-800"
                >
                  Reenviar Código
                </button>
              </div>
              {otpNotice && (
                <p className="mt-4 text-sm text-gray-500">
                  La verificación por código todavía es solo una vista previa del diseño — usa el
                  enlace de abajo para verificar de verdad mientras tanto.
                </p>
              )}
              {resendStatus && <p className="mt-2 text-sm text-gray-500">{resendStatus}</p>}

              {devVerificationUrl && (
                <div className="mx-auto mt-8 max-w-sm rounded-lg border border-dashed border-gray-300 p-3 text-left">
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
            </>
          ) : step === 'age' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                Antes de empezar, necesitamos{' '}
                <span className="text-brand-700">confirmar algo.</span>
              </h1>
              <p className="mt-6 text-2xl font-bold text-gray-900">¿Tienes 18 años o más?</p>
              <p className="mt-3 text-gray-600">
                Latin-love.com es una plataforma para mayores de 18 años.
              </p>

              <div className="mx-auto mt-10 flex max-w-sm flex-col gap-3">
                <button
                  type="button"
                  onClick={() => setStep('choose')}
                  className="rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700"
                >
                  Sí, tengo 18 o más
                </button>
                <button
                  type="button"
                  onClick={() => setStep('underage')}
                  className="rounded-lg bg-brand-900 px-4 py-3 font-semibold text-white hover:bg-brand-800"
                >
                  No
                </button>
              </div>
            </>
          ) : (
            <>
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-gray-900">
                Lo sentimos, todavía no puedes entrar.
              </h1>
              <p className="mt-4 text-gray-600">
                Latin-love.com es una plataforma exclusiva para mayores de 18 años. Vuelve cuando
                cumplas la edad mínima.
              </p>
              <Link
                to="/"
                className="mt-8 inline-block rounded-lg bg-brand-900 px-6 py-3 font-semibold text-white hover:bg-brand-800"
              >
                Volver al inicio
              </Link>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[minmax(0,40%)_1fr]">
      <div className="flex flex-col px-8 py-8 sm:px-14">
        <Link to="/">
          <BrandMark />
        </Link>
        <BackButton onClick={goBack} />

        <div className="mt-8 flex flex-1 flex-col justify-center">
          <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                Encuentra
                <br />
                <span className="text-brand-600">conexiones</span>
                <br />
                sin fronteras.
              </h1>
              <p className="mt-4 max-w-sm text-gray-600">
                Crea tu cuenta y empieza a conocer personas de Latinoamérica.
              </p>

              {step === 'email' ? (
                <form onSubmit={handleSubmit} className="mt-8 flex max-w-sm flex-col gap-3">
                  <input
                    type="email"
                    required
                    placeholder="Correo electrónico"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="rounded-lg border border-gray-300 px-4 py-3 focus:border-brand-500 focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="Contraseña"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="rounded-lg border border-gray-300 px-4 py-3 focus:border-brand-500 focus:outline-none"
                  />
                  {error && <p className="text-sm text-red-500">{error}</p>}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-full bg-brand-500 px-4 py-3 font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
                  >
                    {isSubmitting ? 'Creando cuenta...' : 'Registrarme'}
                  </button>
                </form>
              ) : (
                <div className="mt-8 flex max-w-sm flex-col gap-3">
                  <button
                    type="button"
                    onClick={handleGoogle}
                    className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-3 font-semibold text-gray-800 hover:bg-gray-50"
                  >
                    <GoogleIcon />
                    Continuar con Google
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('email')}
                    className="rounded-lg bg-brand-500 px-4 py-3 font-semibold text-white hover:bg-brand-600"
                  >
                    Continuar con Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhoneNotice(true)}
                    className="rounded-lg bg-brand-900 px-4 py-3 font-semibold text-white hover:bg-brand-800"
                  >
                    Continuar con Teléfono
                  </button>
                  {phoneNotice && (
                    <p className="text-sm text-gray-500">
                      El registro por teléfono estará disponible pronto — por ahora usa Google o
                      Email.
                    </p>
                  )}
                </div>
              )}

              <p className="mt-6 text-sm text-gray-500">
                ¿Ya tienes cuenta?{' '}
                <Link to="/login" className="font-semibold text-brand-600">
                  Inicia sesión
                </Link>
              </p>
            </>
        </div>
      </div>

      <div className="relative hidden overflow-hidden lg:block">
        <div className="absolute inset-0 flex">
          <PhotoPlaceholder tone="night" className="h-full w-1/2" />
          <PhotoPlaceholder tone="sunset" className="h-full w-1/2" />
        </div>

        <div className="absolute inset-0 flex flex-col justify-center gap-4 p-10">
          {BUBBLES.slice(0, 2).map((bubble, index) => (
            <FloatingBubble key={index} {...bubble} />
          ))}
          <div className="flex justify-center">
            <span className="flex h-9 w-9 items-center justify-center text-2xl text-brand-500 drop-shadow">
              ♥
            </span>
          </div>
          {BUBBLES.slice(2).map((bubble, index) => (
            <FloatingBubble key={index} {...bubble} />
          ))}
        </div>
      </div>
    </div>
  )
}
