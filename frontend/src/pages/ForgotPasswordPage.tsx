import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../stores/authStore'
import { resolvePostAuthPath } from '../lib/postAuthRedirect'
import { SiteImage } from '../components/SiteImage'
import { OtpInputs } from '../components/OtpInputs'
import { LanguageSwitcher } from '../components/LanguageSwitcher'

type Step = 'email' | 'reset' | 'success'

function BackArrowIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M12 4l-6 6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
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

// El panel derecho es decorativo — reusa la misma pareja recortada e idioma
// visual de burbujas de chat que ya existen en la landing (hero + Traducción
// en tiempo real), en vez de la foto de pirámides/Bogotá del diseño original:
// ese archivo específico no está entre las imágenes que se entregaron. Si
// llega, este panel es el único lugar donde reemplazarla.
function DecorativePanel() {
  const { t } = useTranslation('auth')
  return (
    <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-brand-950 lg:block">
      <div
        className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-white/10 blur-2xl"
        aria-hidden="true"
      />
      <div
        className="absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-brand-400/20 blur-2xl"
        aria-hidden="true"
      />

      <div className="absolute inset-x-6 bottom-0 top-10 flex items-end justify-center">
        <SiteImage src="hero-pareja.webp" alt="" tone="brand" fit="contain" objectPosition="bottom" className="h-full w-full" />
      </div>

      <div className="absolute left-8 top-12 w-52 rounded-2xl bg-white p-3 shadow-2xl">
        <p className="text-sm text-gray-800">{t('forgotPassword.decorativeChat.message1')}</p>
        <p className="mt-1 text-end text-[10px] text-gray-400">10:30 PM</p>
      </div>
      <div className="absolute right-6 top-40 w-52 rounded-2xl bg-white p-3 shadow-2xl">
        <p className="text-sm text-gray-800">{t('forgotPassword.decorativeChat.message2')}</p>
        <p className="mt-1 text-end text-[10px] text-gray-400">10:32 PM</p>
      </div>
      <div className="absolute bottom-16 left-10 w-56 rounded-2xl bg-white p-3 shadow-2xl">
        <p className="text-sm text-gray-800">{t('forgotPassword.decorativeChat.message3')}</p>
        <p className="mt-1 text-end text-[10px] text-gray-400">10:35 PM</p>
      </div>
    </div>
  )
}

export function ForgotPasswordPage() {
  const { t } = useTranslation('auth')
  const navigate = useNavigate()
  const requestPasswordReset = useAuthStore((state) => state.requestPasswordReset)
  const resetPassword = useAuthStore((state) => state.resetPassword)

  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [devResetCode, setDevResetCode] = useState<string | null>(null)

  const requirements = useMemo(
    () => ({
      length: password.length >= 8,
      uppercase: /[A-Z]/.test(password),
      number: /[0-9]/.test(password),
    }),
    [password],
  )
  const passwordsMatch = password.length > 0 && password === confirmPassword
  const canSubmitReset =
    requirements.length && requirements.uppercase && requirements.number && passwordsMatch && !otpDigits.some((d) => !d)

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
      setError(message ?? t('forgotPassword.request.error'))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleResetSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!passwordsMatch) {
      setError(t('forgotPassword.reset.passwordsMismatch'))
      return
    }
    setIsSubmitting(true)
    try {
      await resetPassword(email, otpDigits.join(''), password)
      setStep('success')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? t('forgotPassword.reset.error'))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleContinue() {
    try {
      navigate(await resolvePostAuthPath())
    } catch {
      // La contraseña ya se cambió con éxito (por eso llegamos a este paso) —
      // un fallo acá es solo de la redirección, no hay que asustar diciendo
      // que algo del cambio de contraseña falló.
      setError(t('forgotPassword.success.continueFailed'))
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4 py-8">
      <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl bg-white shadow-xl shadow-brand-200/40 lg:min-h-[620px] lg:grid-cols-2">
        <div className="relative flex flex-col justify-center px-8 py-12 sm:px-12">
          {step !== 'success' && (
            <button
              type="button"
              onClick={() => (step === 'reset' ? setStep('email') : navigate('/login'))}
              className="absolute left-6 top-6 flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-600 hover:bg-gray-50"
              aria-label={t('forgotPassword.back')}
            >
              <BackArrowIcon />
            </button>
          )}
          <LanguageSwitcher className="absolute right-6 top-6 bg-gray-100" />

          {step === 'email' && (
            <>
              <h1 className="text-2xl font-bold text-gray-900">{t('forgotPassword.request.title')}</h1>
              <p className="mt-2 text-sm text-gray-500">
                {t('forgotPassword.request.subtitle')}
              </p>

              <form onSubmit={handleRequestSubmit} className="mt-8 flex flex-col gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">{t('forgotPassword.request.emailLabel')}</label>
                  <input
                    type="email"
                    required
                    placeholder={t('forgotPassword.request.emailPlaceholder')}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:border-brand-500 focus:outline-none"
                  />
                </div>
                {error && <p className="text-sm text-red-500">{error}</p>}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="mt-2 rounded-lg bg-brand-700 px-4 py-3 font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
                >
                  {isSubmitting ? t('forgotPassword.request.sending') : t('forgotPassword.request.submit')}
                </button>
              </form>
            </>
          )}

          {step === 'reset' && (
            <>
              <h1 className="text-2xl font-bold text-gray-900">{t('forgotPassword.reset.title')}</h1>
              <p className="mt-2 text-sm text-gray-500">
                {t('forgotPassword.reset.subtitle')}
              </p>

              <form onSubmit={handleResetSubmit} className="mt-8 flex flex-col gap-5">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    {t('forgotPassword.reset.codeLabel')}
                  </label>
                  <OtpInputs digits={otpDigits} onChange={setOtpDigits} />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">{t('forgotPassword.reset.newPasswordLabel')}</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder={t('forgotPassword.reset.newPasswordPlaceholder')}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-4 py-2.5 pr-11 focus:border-brand-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      aria-label={showPassword ? t('forgotPassword.reset.hidePassword') : t('forgotPassword.reset.showPassword')}
                    >
                      <EyeIcon open={showPassword} />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">{t('forgotPassword.reset.confirmPasswordLabel')}</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder={t('forgotPassword.reset.confirmPasswordPlaceholder')}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-4 py-2.5 pr-11 focus:border-brand-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      aria-label={showConfirmPassword ? t('forgotPassword.reset.hidePassword') : t('forgotPassword.reset.showPassword')}
                    >
                      <EyeIcon open={showConfirmPassword} />
                    </button>
                  </div>
                  {confirmPassword.length > 0 && !passwordsMatch && (
                    <p className="mt-1 text-xs text-red-500">{t('forgotPassword.reset.passwordsMismatch')}</p>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-gray-500">{t('forgotPassword.reset.requirementsLabel')}</p>
                  <ul className="flex flex-col gap-1">
                    <ChecklistItem met={requirements.length} label={t('forgotPassword.reset.requirements.length')} />
                    <ChecklistItem met={requirements.uppercase} label={t('forgotPassword.reset.requirements.uppercase')} />
                    <ChecklistItem met={requirements.number} label={t('forgotPassword.reset.requirements.number')} />
                  </ul>
                </div>

                {error && <p className="text-sm text-red-500">{error}</p>}

                <button
                  type="submit"
                  disabled={isSubmitting || !canSubmitReset}
                  className="rounded-lg bg-brand-700 px-4 py-3 font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
                >
                  {isSubmitting ? t('forgotPassword.reset.saving') : t('forgotPassword.reset.submit')}
                </button>

                {devResetCode && (
                  <div className="rounded-lg border border-dashed border-gray-300 p-3 text-start">
                    <p className="text-xs text-gray-400">
                      {t('forgotPassword.reset.devCode.prefix')}{' '}
                      <strong>{devResetCode}</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => setOtpDigits(devResetCode.split(''))}
                      className="mt-2 rounded-lg bg-gray-800 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-900"
                    >
                      {t('forgotPassword.reset.devCode.autofill')}
                    </button>
                  </div>
                )}
              </form>
            </>
          )}

          {step === 'success' && (
            <div className="flex flex-col items-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/30">
                <svg width="28" height="28" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M4 10.5l3.5 3.5L16 6"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <h1 className="mt-5 text-2xl font-bold text-gray-900">{t('forgotPassword.success.title')}</h1>
              <p className="mt-2 text-sm text-gray-500">{t('forgotPassword.success.subtitle')}</p>
              {error && <p className="mt-3 text-sm text-red-500">{error}</p>}

              <button
                type="button"
                onClick={handleContinue}
                className="mt-8 w-full rounded-lg bg-brand-700 px-4 py-3 font-semibold text-white hover:bg-brand-800"
              >
                {t('forgotPassword.success.submit')}
              </button>
              {error && (
                <Link to="/login" className="mt-3 text-sm font-semibold text-brand-600">
                  {t('forgotPassword.backToLogin')}
                </Link>
              )}
            </div>
          )}

          {step !== 'success' && (
            <p className="mt-6 text-center text-sm text-gray-500">
              <Link to="/login" className="font-semibold text-brand-600">
                {t('forgotPassword.backToLogin')}
              </Link>
            </p>
          )}
        </div>

        <DecorativePanel />
      </div>
    </div>
  )
}
