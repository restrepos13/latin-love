import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuthStore } from '../stores/authStore'
import { resolvePostAuthPath } from '../lib/postAuthRedirect'
import { SiteImage } from '../components/SiteImage'
import { BrandMark } from '../components/BrandMark'
import { BackButton } from '../components/BackButton'
import { OtpInputs } from '../components/OtpInputs'
import { TermsModal } from '../components/TermsModal'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { trackMetaPixelEvent } from '../lib/metaPixel'

type Step = 'choose' | 'age' | 'underage' | 'email' | 'phone' | 'sent'
type PendingMethod = 'email' | 'phone' | null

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

const REGISTER_CAROUSEL_IMAGES = ['registro-1.webp', 'registro-2.webp', 'registro-3.webp', 'registro-4.webp']
const CAROUSEL_INTERVAL_MS = 5000

// Panel de fotos del registro: rota sola entre 4 imágenes con un fundido, sin
// controles — es puramente decorativo (aria-hidden), así que no necesita
// flechas ni puntos de navegación.
function RegisterImageCarousel({ images }: { images: string[] }) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setIndex((current) => (current + 1) % images.length), CAROUSEL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [images.length])

  return (
    <div className="absolute inset-0" aria-hidden="true">
      <AnimatePresence>
        <motion.div
          key={index}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9, ease: 'easeInOut' }}
          className="absolute inset-0"
        >
          <SiteImage src={images[index]} alt="" tone="night" className="h-full w-full" />
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// Mismo checklist visual que ForgotPasswordPage — antes solo aparecía ahí,
// así que crear la cuenta con "12345678" no daba ninguna señal de que fuera
// una contraseña débil, y restablecerla sí. El backend solo exige 8
// caracteres en los dos casos (auth.schemas.ts): esto es una sugerencia
// visual, no una validación nueva.
function ChecklistItem({ met, label }: { met: boolean; label: string }) {
  return (
    <li className={`flex items-center gap-2 text-xs ${met ? 'text-emerald-600' : 'text-gray-400'}`}>
      <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
        {met ? (
          <path
            d="M4 10.5l3.5 3.5L16 6"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <circle cx="10" cy="10" r="3" fill="currentColor" />
        )}
      </svg>
      {label}
    </li>
  )
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!domain) return email
  const visible = local.slice(0, Math.min(local.length, 9))
  return `${visible}${'*'.repeat(8)}@${domain}`
}

export function RegisterPage() {
  const { t } = useTranslation('auth')
  const navigate = useNavigate()
  const register = useAuthStore((state) => state.register)
  const verifyOtp = useAuthStore((state) => state.verifyOtp)
  const resendVerification = useAuthStore((state) => state.resendVerification)
  const acceptTerms = useAuthStore((state) => state.acceptTerms)

  const [step, setStep] = useState<Step>('choose')
  const [pendingMethod, setPendingMethod] = useState<PendingMethod>(null)
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [otpError, setOtpError] = useState<string | null>(null)
  const [isVerifying, setIsVerifying] = useState(false)
  const [smsNotice, setSmsNotice] = useState(false)
  const [googleNotice, setGoogleNotice] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const passwordRequirements = useMemo(
    () => ({
      length: password.length >= 8,
      uppercase: /[A-Z]/.test(password),
      number: /[0-9]/.test(password),
    }),
    [password],
  )
  const [phoneNumber, setPhoneNumber] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [devVerificationCode, setDevVerificationCode] = useState<string | null>(null)
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const [resendStatus, setResendStatus] = useState<string | null>(null)
  const [showTerms, setShowTerms] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const result = await register(email, password)
      setRegisteredEmail(result.email)
      setDevVerificationCode(result.devVerificationCode ?? null)
      setStep('sent')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? t('register.errors.createAccountFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  function handlePhoneSubmit(event: FormEvent) {
    event.preventDefault()
    setStep('sent')
  }

  async function handleVerifyOtp() {
    if (pendingMethod === 'phone') {
      setSmsNotice(true)
      return
    }
    if (!registeredEmail) return
    setOtpError(null)
    setIsVerifying(true)
    try {
      await verifyOtp(registeredEmail, otpDigits.join(''))
      // Evento estándar de Meta — se dispara acá y no al llenar el
      // formulario de registro porque hasta este punto la cuenta no existe
      // de verdad (sin correo verificado no se puede ni iniciar sesión).
      trackMetaPixelEvent('CompleteRegistration')
      setShowTerms(true)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setOtpError(message ?? t('register.errors.invalidOrExpiredCode'))
    } finally {
      setIsVerifying(false)
    }
  }

  async function handleAcceptTerms() {
    await acceptTerms()
    navigate(await resolvePostAuthPath())
  }

  async function handleResend() {
    if (pendingMethod === 'phone') {
      setSmsNotice(true)
      return
    }
    if (!registeredEmail) return
    setResendStatus(null)
    setOtpError(null)
    const result = await resendVerification(registeredEmail)
    setDevVerificationCode(result.devVerificationCode ?? null)
    setOtpDigits(['', '', '', '', '', ''])
    setResendStatus(t('register.resendSuccess'))
  }

  function handleGoogle() {
    setGoogleNotice(true)
  }

  function handleAgeConfirmed() {
    if (pendingMethod === 'email') setStep('email')
    else if (pendingMethod === 'phone') setStep('phone')
    else handleGoogle()
  }

  function goBack() {
    if (step === 'choose') navigate('/')
    else if (step === 'age') setStep('choose')
    else if (step === 'underage') setStep('age')
    else if (step === 'email' || step === 'phone') setStep('age')
    else setStep(pendingMethod === 'phone' ? 'phone' : 'email')
  }

  if (step === 'age' || step === 'underage' || step === 'phone' || step === 'sent') {
    return (
      <div className="min-h-screen bg-white px-8 py-8 sm:px-14">
        <div className="flex items-center justify-between">
          <Link to="/">
            <BrandMark />
          </Link>
          <LanguageSwitcher className="bg-gray-100" />
        </div>
        <BackButton onClick={goBack} />

        <div className="mx-auto mt-16 max-w-2xl text-center">
          {step === 'sent' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('register.verify.title')}
              </h1>
              <p className="mt-6 text-gray-700">{t('register.verify.subtitle')}</p>
              <p className="mt-1 text-xl font-bold text-gray-900">
                {pendingMethod === 'phone'
                  ? phoneNumber
                  : registeredEmail
                    ? maskEmail(registeredEmail)
                    : ''}
              </p>

              <div className="mt-8">
                <OtpInputs digits={otpDigits} onChange={setOtpDigits} />
              </div>

              {otpError && <p className="mt-4 text-sm text-red-500">{otpError}</p>}
              {smsNotice && (
                <p className="mt-4 text-sm text-gray-500">
                  {t('register.verify.smsComingSoon')}
                </p>
              )}

              <div className="mx-auto mt-6 flex max-w-sm flex-col gap-3">
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={isVerifying || otpDigits.some((d) => !d)}
                  className="rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isVerifying ? t('register.verify.verifying') : t('register.verify.continue')}
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  className="rounded-lg bg-brand-900 px-4 py-3 font-semibold text-white hover:bg-brand-800"
                >
                  {t('register.verify.resendCode')}
                </button>
              </div>
              {resendStatus && <p className="mt-2 text-sm text-gray-500">{resendStatus}</p>}

              {pendingMethod === 'email' && devVerificationCode && (
                <div className="mx-auto mt-8 max-w-sm rounded-lg border border-dashed border-gray-300 p-3 text-start">
                  <p className="text-xs text-gray-400">
                    {t('register.verify.devCode.prefix')}{' '}
                    <strong>{devVerificationCode}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setOtpDigits(devVerificationCode.split(''))}
                    className="mt-2 inline-block rounded-lg bg-gray-800 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-900"
                  >
                    {t('register.verify.devCode.autofill')}
                  </button>
                </div>
              )}
            </>
          ) : step === 'phone' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('register.phone.title')}
              </h1>
              <p className="mt-3 text-gray-700">{t('register.phone.subtitle')}</p>

              <form onSubmit={handlePhoneSubmit} className="mx-auto mt-8 max-w-sm text-start">
                <label className="block text-sm font-medium text-gray-700">{t('register.phone.label')}</label>
                <input
                  required
                  type="tel"
                  value={phoneNumber}
                  onChange={(event) => setPhoneNumber(event.target.value)}
                  placeholder={t('register.phone.placeholder')}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-brand-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700"
                >
                  {t('register.phone.continue')}
                </button>
              </form>
            </>
          ) : step === 'age' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('register.age.titlePrefix')}{' '}
                <span className="text-brand-700">{t('register.age.titleHighlight')}</span>
              </h1>
              <p className="mt-6 text-2xl font-bold text-gray-900">{t('register.age.question')}</p>
              <p className="mt-3 text-gray-600">
                {t('register.age.disclaimer')}
              </p>

              <div className="mx-auto mt-10 flex max-w-sm flex-col gap-3">
                <button
                  type="button"
                  onClick={handleAgeConfirmed}
                  className="rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700"
                >
                  {t('register.age.confirm')}
                </button>
                <button
                  type="button"
                  onClick={() => setStep('underage')}
                  className="rounded-lg bg-brand-900 px-4 py-3 font-semibold text-white hover:bg-brand-800"
                >
                  {t('register.age.deny')}
                </button>
              </div>
            </>
          ) : (
            <>
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-gray-900">
                {t('register.underage.title')}
              </h1>
              <p className="mt-4 text-gray-600">
                {t('register.underage.message')}
              </p>
              <Link
                to="/"
                className="mt-8 inline-block rounded-lg bg-brand-900 px-6 py-3 font-semibold text-white hover:bg-brand-800"
              >
                {t('register.underage.backHome')}
              </Link>
            </>
          )}
        </div>

        {/* El paso 'sent' se queda en este bloque incluso después de un OTP
            válido (handleVerifyOtp solo cambia showTerms, no step) — sin este
            render acá, TermsModal solo existía en el otro bloque de abajo y el
            registro por email quedaba atascado en la pantalla de OTP para
            siempre tras verificar el código. */}
        <AnimatePresence>{showTerms && <TermsModal onAccept={handleAcceptTerms} />}</AnimatePresence>
      </div>
    )
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[minmax(0,40%)_1fr]">
      <div className="flex flex-col px-8 py-8 sm:px-14">
        <div className="flex items-center justify-between">
          <Link to="/">
            <BrandMark />
          </Link>
          <LanguageSwitcher className="bg-gray-100" />
        </div>
        <BackButton onClick={goBack} />

        <div className="mt-8 flex flex-1 flex-col justify-center">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
            {t('register.hero.line1')}
            <br />
            <span className="text-brand-600">{t('register.hero.line2')}</span>
            <br />
            {t('register.hero.line3')}
          </h1>
          <p className="mt-4 max-w-sm text-gray-600">
            {t('register.subtitle')}
          </p>

          {step === 'email' ? (
            <form onSubmit={handleSubmit} className="mt-8 flex max-w-sm flex-col gap-3">
              <input
                type="email"
                required
                placeholder={t('register.emailPlaceholder')}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="rounded-lg border border-gray-300 px-4 py-3 focus:border-brand-500 focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder={t('register.passwordPlaceholder')}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="rounded-lg border border-gray-300 px-4 py-3 focus:border-brand-500 focus:outline-none"
              />
              <ul className="-mt-1 flex flex-col gap-1">
                <ChecklistItem met={passwordRequirements.length} label={t('register.requirements.length')} />
                <ChecklistItem met={passwordRequirements.uppercase} label={t('register.requirements.uppercase')} />
                <ChecklistItem met={passwordRequirements.number} label={t('register.requirements.number')} />
              </ul>
              {error && <p className="text-sm text-red-500">{error}</p>}
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-full bg-brand-500 px-4 py-3 font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
              >
                {isSubmitting ? t('register.creatingAccount') : t('register.submit')}
              </button>
            </form>
          ) : (
            <div className="mt-8 flex max-w-sm flex-col gap-3">
              {/* A diferencia de Teléfono (ver comentario abajo), este aviso es
                  a propósito: Google sí está configurado y funcionando, pero
                  se pidió explícitamente mostrarlo como "Próximamente" por
                  ahora. No pasa por el paso de edad — no tiene sentido
                  preguntar 18+ para terminar en un aviso. */}
              <button
                type="button"
                onClick={handleGoogle}
                className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-3 font-semibold text-gray-800 hover:bg-gray-50"
              >
                <GoogleIcon />
                {t('register.continueWithGoogle')}
              </button>
              {googleNotice && (
                <p className="text-center text-sm text-gray-500">
                  {t('register.googleComingSoon')}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  setPendingMethod('email')
                  setStep('age')
                }}
                className="rounded-lg bg-brand-500 px-4 py-3 font-semibold text-white hover:bg-brand-600"
              >
                {t('register.continueWithEmail')}
              </button>
              {/* "Continuar con Teléfono" está oculto hasta que exista el flujo
                  de verdad. Estaba en el embudo principal con el mismo peso
                  visual que Email y Google, y al pulsarlo decía "Enviamos un
                  código de 6 dígitos" sin llamar a ningún endpoint, para
                  terminar en "estará disponible pronto" — el registro es el
                  peor sitio posible para un callejón sin salida. El resto del
                  flujo (pendingMethod === 'phone') sigue en el archivo, así que
                  reactivarlo es volver a mostrar este botón. */}
            </div>
          )}

          <p className="mt-6 text-sm text-gray-500">
            {t('register.haveAccount')}{' '}
            <Link to="/login" className="font-semibold text-brand-600">
              {t('register.signIn')}
            </Link>
          </p>
        </div>
      </div>

      <div className="relative hidden overflow-hidden lg:block">
        <RegisterImageCarousel images={REGISTER_CAROUSEL_IMAGES} />
      </div>

      <AnimatePresence>{showTerms && <TermsModal onAccept={handleAcceptTerms} />}</AnimatePresence>
    </div>
  )
}
