import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { api } from '../lib/api'

interface ReportModalProps {
  targetUserId: string
  targetName: string
  onClose: () => void
}

export function ReportModal({ targetUserId, targetName, onClose }: ReportModalProps) {
  const { t } = useTranslation('matches')
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!reason.trim()) return
    setIsSubmitting(true)
    try {
      await api.post('/reports', { targetUserId, reason: reason.trim() })
      setSubmitted(true)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
      >
        {submitted ? (
          <>
            <h2 className="text-lg font-bold text-gray-800">{t('report.submittedTitle')}</h2>
            <p className="mt-2 text-sm text-gray-600">{t('report.submittedMessage')}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 w-full rounded-lg bg-brand-500 px-4 py-2 font-semibold text-white hover:bg-brand-600"
            >
              {t('report.close')}
            </button>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <h2 className="text-lg font-bold text-gray-800">{t('report.title', { name: targetName })}</h2>
            <textarea
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t('report.placeholder')}
              rows={4}
              className="mt-3 w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-lg px-4 py-2 font-semibold text-gray-500 hover:bg-gray-100"
              >
                {t('report.cancel')}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 rounded-lg bg-red-500 px-4 py-2 font-semibold text-white hover:bg-red-600 disabled:opacity-60"
              >
                {isSubmitting ? t('report.submitting') : t('report.submit')}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
  )
}
