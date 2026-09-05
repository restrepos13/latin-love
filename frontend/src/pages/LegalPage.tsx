import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { BrandMark } from '../components/BrandMark'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { LegalContentView } from '../components/LegalContentView'
import { useLegalContent } from '../lib/useLegalContent'

/**
 * Páginas legales públicas (sin sesión): el pie de la landing las enlazaba como
 * texto inerte, así que "Términos y condiciones" y "Política de privacidad" no
 * llevaban a ninguna parte. Ahora existen y son enlazables desde fuera.
 *
 * Términos y Privacidad se piden en vivo a GET /legal/:type (editable desde
 * el panel de DEV, ver LegalDocumentsPage.tsx) para que el modal de
 * aceptación y estas páginas nunca puedan divergir — una sola fuente real.
 */
function LegalShell({ title, children }: { title: string; children: React.ReactNode }) {
  const { t } = useTranslation('legal')
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <Link to="/">
            <BrandMark />
          </Link>
          <div className="flex items-center gap-4">
            <LanguageSwitcher />
            <Link to="/" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
              {t('common.backToHome')}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-3xl font-extrabold text-gray-900">{title}</h1>
        {children}
      </main>
    </div>
  )
}

export function TermsPage() {
  const { t } = useTranslation('legal')
  const { content, isLoading, error } = useLegalContent('terms')
  return (
    <LegalShell title={t('terms.title')}>
      <div className="mt-8">
        {isLoading && <p className="text-sm text-gray-400">{t('common.loading')}</p>}
        {error && <p className="text-sm text-red-500">{t('common.loadError')}</p>}
        {content && <LegalContentView content={content} />}
      </div>
    </LegalShell>
  )
}

// A diferencia de Privacidad, esto no necesita esperar a un abogado: es una
// descripción técnica exacta de lo que hace la app hoy, no una interpretación
// legal. Latin-love.com no usa cookies de analítica, publicidad ni
// rastreo de terceros — solo una cookie estrictamente necesaria para
// mantener la sesión (ver backend/src/lib/jwt.ts).
export function CookiePolicyPage() {
  const { t } = useTranslation('legal')
  return (
    <LegalShell title={t('cookies.title')}>
      <p className="mt-4 leading-relaxed text-gray-600">{t('cookies.intro')}</p>

      <div className="mt-6 overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-gray-200 text-xs tracking-wide text-gray-400 uppercase">
            <tr>
              <th className="px-4 py-3">{t('cookies.table.cookieHeader')}</th>
              <th className="px-4 py-3">{t('cookies.table.purposeHeader')}</th>
              <th className="px-4 py-3">{t('cookies.table.durationHeader')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-gray-700">
            <tr>
              <td className="px-4 py-3 font-mono text-xs">refreshToken</td>
              <td className="px-4 py-3">{t('cookies.table.refreshTokenPurpose')}</td>
              <td className="px-4 py-3">{t('cookies.table.refreshTokenDuration')}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="mt-6 leading-relaxed text-gray-600">{t('cookies.footer')}</p>
    </LegalShell>
  )
}

export function PrivacyPage() {
  const { t } = useTranslation('legal')
  const { content, isLoading, error } = useLegalContent('privacy')
  return (
    <LegalShell title={t('privacy.title')}>
      <div className="mt-8">
        {isLoading && <p className="text-sm text-gray-400">{t('common.loading')}</p>}
        {error && <p className="text-sm text-red-500">{t('common.loadError')}</p>}
        {content && <LegalContentView content={content} />}
      </div>
    </LegalShell>
  )
}
