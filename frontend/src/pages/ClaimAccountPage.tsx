import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { api } from '../lib/api'
import { BrandMark } from '../components/BrandMark'
import { LanguageSwitcher } from '../components/LanguageSwitcher'

const MESSAGE_MAX_LENGTH = 400

export function ClaimAccountPage() {
  const { t } = useTranslation('auth')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      await api.post('/account-claims', { name, email, message })
      setSent(true)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? t('claimAccount.error'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4 py-8">
      <div className="relative w-full max-w-md rounded-2xl bg-white p-8 shadow-xl shadow-brand-200/40">
        <LanguageSwitcher className="absolute right-6 top-6 bg-gray-100" />
        <BrandMark className="text-lg" />

        {sent ? (
          <div className="mt-8 flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white">
              <svg width="24" height="24" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M4 10.5l3.5 3.5L16 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <h1 className="mt-4 text-xl font-bold text-gray-900">{t('claimAccount.success.title')}</h1>
            <p className="mt-2 text-sm text-gray-500">{t('claimAccount.success.subtitle')}</p>
            <Link to="/login" className="mt-6 text-sm font-semibold text-brand-600">
              {t('claimAccount.backToLogin')}
            </Link>
          </div>
        ) : (
          <>
            <h1 className="mt-6 text-xl font-bold text-gray-900">{t('claimAccount.title')}</h1>
            <p className="mt-2 text-sm text-gray-500">{t('claimAccount.subtitle')}</p>

            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">{t('claimAccount.nameLabel')}</label>
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:border-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">{t('claimAccount.emailLabel')}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:border-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">{t('claimAccount.messageLabel')}</label>
                <textarea
                  required
                  rows={4}
                  maxLength={MESSAGE_MAX_LENGTH}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder={t('claimAccount.messagePlaceholder')}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2.5 focus:border-brand-500 focus:outline-none"
                />
                <p className="mt-1 text-end text-xs text-gray-400">
                  {message.length}/{MESSAGE_MAX_LENGTH}
                </p>
              </div>

              {error && <p className="text-sm text-red-500">{error}</p>}

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 rounded-lg bg-brand-700 px-4 py-3 font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
              >
                {isSubmitting ? t('claimAccount.submitting') : t('claimAccount.submit')}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-gray-500">
              <Link to="/login" className="font-semibold text-brand-600">
                {t('claimAccount.backToLogin')}
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
