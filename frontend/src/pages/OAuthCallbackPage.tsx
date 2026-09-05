import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { useAuthStore } from '../stores/authStore'
import { resolvePostAuthPath } from '../lib/postAuthRedirect'
import { TermsModal } from '../components/TermsModal'
import { trackMetaPixelEvent } from '../lib/metaPixel'

export function OAuthCallbackPage() {
  const { t } = useTranslation('auth')
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const setToken = useAuthStore((state) => state.setToken)
  const acceptTerms = useAuthStore((state) => state.acceptTerms)
  const [showTerms, setShowTerms] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Cuando el fallo pasa DESPUÉS de aceptar términos (esos ya se guardaron
  // de verdad), "Reintentar" solo debe repetir la redirección, no volver a
  // mostrar el modal de términos — por eso este flag aparte de `attempt`.
  const [postAcceptFailed, setPostAcceptFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (postAcceptFailed) return
    const token = searchParams.get('token')
    if (!token) {
      // Antes esto redirigía a /login en silencio — quien venía de intentar
      // entrar con Google no tenía ninguna pista de por qué volvió al login.
      setError(t('oauthCallback.missingToken'))
      return
    }
    setToken(token)
    setError(null)
    // isNew solo viene en true cuando esta cuenta se acaba de crear en este
    // mismo login con Google — un usuario que ya existía no lo ve otra vez.
    if (searchParams.get('isNew') === 'true') {
      // Cuenta nueva de verdad — con Google el correo ya viene verificado,
      // así que este es el punto equivalente al de RegisterPage.tsx.
      trackMetaPixelEvent('CompleteRegistration')
      setShowTerms(true)
      return
    }
    resolvePostAuthPath()
      .then((path) => navigate(path, { replace: true }))
      .catch(() => {
        // Sin este catch, un fallo acá (red, 401, 500) dejaba a la persona
        // viendo "Conectando tu cuenta..." para siempre, sin salida.
        setError(t('oauthCallback.error'))
      })
  }, [searchParams, setToken, navigate, attempt, postAcceptFailed, t])

  async function handleAcceptTerms() {
    // Si esto lanza, TermsModal lo atrapa y muestra su propio error — el
    // modal sigue abierto, correcto, todavía no se aceptó nada.
    await acceptTerms()
    setShowTerms(false)
    try {
      navigate(await resolvePostAuthPath(), { replace: true })
    } catch {
      setError(t('oauthCallback.error'))
      setPostAcceptFailed(true)
    }
  }

  function retry() {
    setError(null)
    if (postAcceptFailed) {
      resolvePostAuthPath()
        .then((path) => navigate(path, { replace: true }))
        .catch(() => setError(t('oauthCallback.error')))
    } else {
      setAttempt((current) => current + 1)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center text-gray-500">
      {error ? (
        <>
          <p className="text-sm text-red-500">{error}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={retry}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {t('oauthCallback.retry')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200"
            >
              {t('oauthCallback.backToLogin')}
            </button>
          </div>
        </>
      ) : (
        t('oauthCallback.connecting')
      )}
      <AnimatePresence>{showTerms && <TermsModal onAccept={handleAcceptTerms} />}</AnimatePresence>
    </div>
  )
}
