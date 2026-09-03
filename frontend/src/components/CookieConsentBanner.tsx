import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

const STORAGE_KEY = 'cookie-notice-acknowledged'

// No es un banner de "aceptar/rechazar" cookies de rastreo — la app no tiene
// ninguna (ver /cookies). Es un aviso de una sola cookie estrictamente
// necesaria para la sesión, que por eso no se puede "rechazar" sin dejar de
// poder iniciar sesión. Mostrar un botón de "rechazar" ahí sería fingir una
// opción que no existe.
export function CookieConsentBanner() {
  const { t } = useTranslation('legal')
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setVisible(true)
    } catch {
      // Sin acceso a localStorage (navegación privada estricta, por ejemplo)
      // no hay dónde recordar la elección — mejor no mostrar el aviso que
      // mostrarlo en cada carga de página.
    }
  }, [])

  function dismiss() {
    setVisible(false)
    try {
      localStorage.setItem(STORAGE_KEY, 'true')
    } catch {
      // Se cierra igual aunque no se pueda recordar la elección.
    }
  }

  if (!visible) return null

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          {t('cookieBanner.message')}{' '}
          <Link to="/cookies" className="font-semibold text-brand-600 hover:text-brand-700">
            {t('cookieBanner.linkText')}
          </Link>
          .
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="shrink-0 rounded-full bg-brand-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          {t('cookieBanner.dismiss')}
        </button>
      </div>
    </div>
  )
}
