import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { BrandMark } from '../components/BrandMark'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { TERMS_LAST_UPDATED, TERMS_SECTIONS } from '../lib/termsContent'

/**
 * Páginas legales públicas (sin sesión): el pie de la landing las enlazaba como
 * texto inerte, así que "Términos y condiciones" y "Política de privacidad" no
 * llevaban a ninguna parte. Ahora existen y son enlazables desde fuera.
 *
 * Los Términos reusan el mismo contenido que acepta el usuario al registrarse
 * (lib/termsContent.ts) para que no puedan divergir: una versión en el modal y
 * otra distinta en la web sería peor que no tener página.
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
  return (
    <LegalShell title={t('terms.title')}>
      <p className="mt-1 text-sm text-gray-500">{t('common.lastUpdated', { date: TERMS_LAST_UPDATED })}</p>

      <div className="mt-8 flex flex-col gap-6">
        {TERMS_SECTIONS.map((section) => (
          <section key={section.heading}>
            <h2 className="text-base font-bold text-gray-800">{section.heading}</h2>
            {section.body && <p className="mt-1 leading-relaxed text-gray-600">{section.body}</p>}
            {section.items && (
              <ul className="mt-1 list-disc space-y-1 pl-5 leading-relaxed text-gray-600">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {section.note && <p className="mt-1 leading-relaxed text-gray-600">{section.note}</p>}
          </section>
        ))}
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
  return (
    <LegalShell title={t('privacy.title')}>
      {/* Deliberadamente NO se publica un texto legal inventado. Latin Love
          trata ubicación, fotos, orientación y teléfono: la política tiene que
          redactarla un abogado (RGPD y Habeas Data). Esta página existe para
          que el enlace funcione y para decir con honestidad en qué estado
          está — publicar un texto de relleno como si fuera vinculante sería
          peor que no tener página. El contenido definitivo entra acá tal cual
          llegue, sin tocar rutas ni enlaces. */}
      <p className="mt-4 leading-relaxed text-gray-600">{t('privacy.intro')}</p>

      <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
        <h2 className="text-base font-bold text-gray-800">{t('privacy.meanwhile.title')}</h2>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-gray-600">
          <li>
            {t('privacy.meanwhile.deleteAccount.before')}{' '}
            <Link to="/settings" className="font-semibold text-brand-600 hover:text-brand-700">
              {t('privacy.meanwhile.deleteAccount.linkText')}
            </Link>
            {t('privacy.meanwhile.deleteAccount.after')}
          </li>
          <li>
            {t('privacy.meanwhile.contact.before')}{' '}
            <a
              href="mailto:soporte@latin-love.com"
              className="font-semibold text-brand-600 hover:text-brand-700"
            >
              soporte@latin-love.com
            </a>
            .
          </li>
          <li>
            {t('privacy.meanwhile.termsLink.before')}{' '}
            <Link to="/terms" className="font-semibold text-brand-600 hover:text-brand-700">
              {t('privacy.meanwhile.termsLink.linkText')}
            </Link>{' '}
            {t('privacy.meanwhile.termsLink.after')}
          </li>
        </ul>
      </div>
    </LegalShell>
  )
}
