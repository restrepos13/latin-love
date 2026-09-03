import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'

export function VerifyEmailPage() {
  const { t } = useTranslation('auth')
  const [searchParams] = useSearchParams()
  const COPY: Record<string, { title: string; message: string }> = {
    success: {
      title: t('verifyEmail.success.title'),
      message: t('verifyEmail.success.message'),
    },
    expired: {
      title: t('verifyEmail.expired.title'),
      message: t('verifyEmail.expired.message'),
    },
    invalid: {
      title: t('verifyEmail.invalid.title'),
      message: t('verifyEmail.invalid.message'),
    },
  }
  const status = searchParams.get('status') ?? 'invalid'
  const copy = COPY[status] ?? COPY.invalid

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-lg">
        <h1 className="text-2xl font-extrabold text-brand-600">{copy.title}</h1>
        <p className="mt-3 text-gray-600">{copy.message}</p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-lg bg-brand-500 px-4 py-2 font-semibold text-white hover:bg-brand-600"
        >
          {t('verifyEmail.link')}
        </Link>
      </div>
    </div>
  )
}
