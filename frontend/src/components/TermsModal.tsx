import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { BrandMark } from './BrandMark'
import { LegalContentView } from './LegalContentView'
import { useLegalContent } from '../lib/useLegalContent'

interface TermsModalProps {
  onAccept: () => Promise<void> | void
}

// Aparece una sola vez, justo después de crear la cuenta (ver RegisterPage.tsx
// y OAuthCallbackPage.tsx) — no es descartable con click afuera ni tiene botón
// de cerrar a propósito, es un paso requerido del registro, no un aviso opcional.
export function TermsModal({ onAccept }: TermsModalProps) {
  const { t } = useTranslation('legal')
  const { content, isLoading, error: loadError } = useLegalContent('terms')
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState(false)
  const [isChecked, setIsChecked] = useState(false)
  const [isAccepting, setIsAccepting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Si el contenido ya cabe sin necesidad de scroll, no bloquea la
    // aceptación — corre de nuevo cuando el texto real llega (antes de eso,
    // el contenedor está vacío/cargando y esta condición no significa nada).
    if (isLoading || !content) return
    const el = contentRef.current
    if (el && el.scrollHeight <= el.clientHeight) setHasScrolledToEnd(true)
  }, [isLoading, content])

  function handleScroll() {
    const el = contentRef.current
    if (!el) return
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setHasScrolledToEnd(true)
  }

  async function handleAccept() {
    setError(null)
    setIsAccepting(true)
    try {
      await onAccept()
    } catch {
      // Este modal no se puede cerrar ni descartar (ver comentario del
      // componente) — sin este mensaje, un fallo de red o del servidor dejaba
      // el botón re-habilitado sin ninguna señal visible de que algo falló.
      setError(t('termsModal.errors.saveFailed'))
    } finally {
      setIsAccepting(false)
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
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl"
      >
        <div className="border-b border-gray-100 px-6 py-4 text-center">
          <BrandMark className="text-2xl" />
          <h2 className="mt-2 text-lg font-bold text-gray-900">{t('terms.title')}</h2>
        </div>

        <div ref={contentRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-6 py-4">
          {isLoading && <p className="text-center text-sm text-gray-400">{t('common.loading')}</p>}
          {loadError && (
            <p className="text-center text-sm text-red-500">{t('common.loadError')}</p>
          )}
          {content && <LegalContentView content={content} />}
        </div>

        <div className="border-t border-gray-100 px-6 py-4">
          {!hasScrolledToEnd && (
            <p className="mb-2 text-center text-xs text-gray-400">{t('termsModal.scrollPrompt')}</p>
          )}
          <label
            className={`mb-3 flex items-start gap-2 text-sm text-gray-700 ${
              hasScrolledToEnd ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
            }`}
          >
            <input
              type="checkbox"
              checked={isChecked}
              disabled={!hasScrolledToEnd}
              onChange={(event) => setIsChecked(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            />
            {t('termsModal.acceptCheckbox')}
          </label>
          {error && <p className="mb-2 text-center text-sm text-red-500">{error}</p>}
          <button
            type="button"
            onClick={handleAccept}
            disabled={!hasScrolledToEnd || !isChecked || isAccepting}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isAccepting ? t('termsModal.saving') : t('termsModal.continue')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
