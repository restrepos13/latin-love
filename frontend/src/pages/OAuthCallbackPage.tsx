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

  useEffect(() => {
    const token = searchParams.get('token')
    if (!token) {
      navigate('/login', { replace: true })
      return
    }
    setToken(token)
    // isNew solo viene en true cuando esta cuenta se acaba de crear en este
    // mismo login con Google — un usuario que ya existía no lo ve otra vez.
    if (searchParams.get('isNew') === 'true') {
      // Cuenta nueva de verdad — con Google el correo ya viene verificado,
      // así que este es el punto equivalente al de RegisterPage.tsx.
      trackMetaPixelEvent('CompleteRegistration')
      setShowTerms(true)
      return
    }
    resolvePostAuthPath().then((path) => navigate(path, { replace: true }))
  }, [searchParams, setToken, navigate])

  async function handleAcceptTerms() {
    await acceptTerms()
    navigate(await resolvePostAuthPath(), { replace: true })
  }

  return (
    <div className="flex min-h-screen items-center justify-center text-gray-500">
      {t('oauthCallback.connecting')}
      <AnimatePresence>{showTerms && <TermsModal onAccept={handleAcceptTerms} />}</AnimatePresence>
    </div>
  )
}
