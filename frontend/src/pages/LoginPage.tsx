import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../stores/authStore'
import { resolvePostAuthPath } from '../lib/postAuthRedirect'
import { SiteImage } from '../components/SiteImage'
import { BrandMark } from '../components/BrandMark'
import { BackButton } from '../components/BackButton'
import { LanguageSwitcher } from '../components/LanguageSwitcher'

const HIDDEN_TAP_COUNT = 5
const HIDDEN_TAP_WINDOW_MS = 3000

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

function EyeIcon({ open }: { open: boolean }) {
  if (!open) {
    return (
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="10" cy="10" r="2.3" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    )
  }
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M2.5 2.5l15 15M8.4 8.5a2.3 2.3 0 003.1 3.1M6.2 6.3C4 7.6 2 10 2 10s3 5.5 8 5.5c1.5 0 2.8-.5 3.9-1.2M11 4.7c2.9.3 5.8 2.6 7 5.3 0 0-.7 1.6-2.2 3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function LoginPage() {
  const { t } = useTranslation('auth')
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
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsVerification, setNeedsVerification] = useState(false)
  const [accountPendingDeletion, setAccountPendingDeletion] = useState(false)
  const [resendStatus, setResendStatus] = useState<string | null>(null)
  const [googleNotice, setGoogleNotice] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNeedsVerification(false)
    setAccountPendingDeletion(false)
    setResendStatus(null)
    setIsSubmitting(true)
    try {
      await login(email, password)
      navigate(await resolvePostAuthPath())
    } catch (err) {
      const code = isAxiosError(err) ? err.response?.data?.code : undefined
      // El backend manda estos mensajes en inglés para logs/depuración, no
      // para mostrárselos a la persona — de ahí el mapeo explícito en vez de
      // reenviar `message` tal cual.
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      if (code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true)
        setError(t('login.errors.emailNotVerified'))
      } else if (code === 'ACCOUNT_PENDING_DELETION') {
        setAccountPendingDeletion(true)
      } else if (message === 'Account suspended') {
        setError(t('login.errors.accountSuspended'))
      } else if (typeof message === 'string' && message.startsWith('Too many failed attempts')) {
        setError(t('login.errors.tooManyAttempts'))
      } else {
        setError(t('login.errors.invalidCredentials'))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResend() {
    setResendStatus(null)
    await resendVerification(email)
    setResendStatus(t('login.resendSuccess'))
  }

  function handleGoogleLogin() {
    setGoogleNotice(true)
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[minmax(0,40%)_1fr]">
      <div className="flex flex-col px-8 py-8 sm:px-14">
        {/* Sin <Link>: tocar 5 veces seguidas el logo lleva a /staff-login. Si
            navegara al primer clic, el gesto nunca llegaría a completarse. */}
        <div className="flex items-center justify-between">
          <div onClick={handleTitleTap} className="w-fit cursor-default select-none">
            <BrandMark />
          </div>
          <LanguageSwitcher className="bg-gray-100" />
        </div>
        <BackButton onClick={() => navigate('/')} />

        <div className="mt-8 flex flex-1 flex-col justify-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
            {t('login.title')}
          </h1>
          <p className="mt-2 text-gray-600">{t('login.subtitle')}</p>

          <div className="mt-8 flex max-w-sm flex-col gap-3">
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-3 font-semibold text-gray-800 hover:bg-gray-50"
            >
              <GoogleIcon />
              {t('login.continueWithGoogle')}
            </button>
            {googleNotice && (
              <p className="text-center text-sm text-gray-500">{t('login.googleComingSoon')}</p>
            )}

            <div className="my-1 flex items-center gap-3 text-xs text-gray-400">
              <div className="h-px flex-1 bg-gray-200" />
              {t('login.orContinueWith')}
              <div className="h-px flex-1 bg-gray-200" />
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">{t('login.email')}</label>
                <input
                  type="email"
                  required
                  placeholder={t('login.emailPlaceholder')}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:border-brand-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">{t('login.password')}</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder={t('login.passwordPlaceholder')}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5 pr-11 focus:border-brand-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                  >
                    <EyeIcon open={showPassword} />
                  </button>
                </div>
              </div>

              {error && <p className="text-sm text-red-500">{error}</p>}
              {accountPendingDeletion && (
                <p className="text-sm text-red-500">
                  {t('login.errors.accountPendingDeletion')}{' '}
                  <Link to="/reclamar-cuenta" className="font-semibold text-brand-600 underline">
                    {t('login.errors.claimAccountLink')}
                  </Link>
                </p>
              )}
              {needsVerification && (
                <button
                  type="button"
                  onClick={handleResend}
                  className="text-start text-sm font-semibold text-brand-600"
                >
                  {t('login.resendVerification')}
                </button>
              )}
              {resendStatus && <p className="text-sm text-gray-500">{resendStatus}</p>}

              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {isSubmitting ? t('login.submitting') : t('login.submit')}
              </button>

              <Link to="/forgot-password" className="text-center text-sm font-semibold text-brand-600">
                {t('login.forgotPassword')}
              </Link>
            </form>

            <p className="mt-2 text-center text-sm text-gray-500">{t('login.noAccount')}</p>
            <Link
              to="/register"
              className="rounded-lg border border-brand-600 px-4 py-3 text-center font-semibold text-brand-600 hover:bg-brand-50"
            >
              {t('login.createAccount')}
            </Link>
          </div>
        </div>
      </div>

      <div className="relative hidden overflow-hidden lg:block">
        <SiteImage src="registro-1.webp" alt="" tone="night" className="absolute inset-0 h-full w-full" />
      </div>
    </div>
  )
}
