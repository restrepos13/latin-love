import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SiteImage } from '../components/SiteImage'
import { SwipeActionButtons } from '../components/SwipeActionButtons'
import { HowItWorksSection } from '../components/HowItWorksSection'
import { AffinityFeatureSection } from '../components/AffinityFeatureSection'
import { TranslationFeatureSection } from '../components/TranslationFeatureSection'
import { StoriesSection } from '../components/StoriesSection'
import { TrustSection } from '../components/TrustSection'
import { Footer } from '../components/Footer'
import { BrandMark } from '../components/BrandMark'
import { LanguageSwitcher } from '../components/LanguageSwitcher'

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="10" className="fill-brand-100" />
      <path
        d="M6 10.5l2.5 2.5L14 7.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-brand-600"
      />
    </svg>
  )
}

function HeartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="10" className="fill-brand-100" />
      <path
        d="M10 14.2s-4-2.5-4-5.4a2.4 2.4 0 0 1 4-1.8 2.4 2.4 0 0 1 4 1.8c0 2.9-4 5.4-4 5.4z"
        className="fill-brand-600"
      />
    </svg>
  )
}

function SparkleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="10" className="fill-brand-100" />
      <path
        d="M10.5 5.5l.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8z"
        className="fill-brand-600"
      />
    </svg>
  )
}

function FlagBadge({ emoji, label }: { emoji: string; label: string }) {
  return (
    <div
      className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-2xl shadow-lg ring-1 ring-black/5"
      role="img"
      aria-label={label}
    >
      {emoji}
    </div>
  )
}

const PROFILE_TAG_KEYS = ['music', 'photography', 'art', 'design'] as const

export function LandingPage() {
  const { t } = useTranslation('landing')

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      {/* A 360px no caben el logo y dos botones sólidos: el de iniciar sesión
          tapaba la marca. En móvil pasa a ser enlace de texto —menos peso
          visual y ~40px menos— y recupera su forma de botón desde sm. */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-5 sm:gap-3 sm:px-8 sm:py-6">
        <BrandMark className="shrink-0 text-sm sm:text-xl" />
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <LanguageSwitcher className="bg-gray-100" />
          <Link
            to="/login"
            className="rounded-full px-1 py-2 text-xs font-semibold whitespace-nowrap text-brand-700 transition hover:text-brand-800 sm:bg-brand-500 sm:px-5 sm:py-2.5 sm:text-sm sm:text-white sm:shadow-sm sm:hover:bg-brand-600 sm:hover:text-white"
          >
            {t('nav.login')}
          </Link>
          <Link
            to="/register"
            className="rounded-full bg-brand-900 px-3 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-sm transition hover:bg-brand-800 sm:px-5 sm:py-2.5 sm:text-sm"
          >
            {t('nav.register')}
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-16 px-6 py-10 sm:px-8 lg:grid-cols-2 lg:py-20">
        <div>
          <h1 className="text-balance text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
            {t('hero.titlePart1')}{' '}
            <span className="bg-gradient-to-r from-brand-600 to-brand-800 bg-clip-text text-transparent">
              {t('hero.titlePart2')}
            </span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-gray-600">{t('hero.subtitle')}</p>

          <Link
            to="/register"
            className="mt-8 inline-block rounded-full bg-gradient-to-r from-brand-900 to-brand-800 px-8 py-3.5 text-base font-semibold text-white shadow-lg shadow-brand-900/20 transition hover:from-brand-800 hover:to-brand-700"
          >
            {t('hero.cta')}
          </Link>

          <div className="mt-10 flex flex-wrap gap-x-8 gap-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <CheckIcon />
              {t('hero.features.realProfiles')}
            </div>
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <HeartIcon />
              {t('hero.features.commonInterests')}
            </div>
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <SparkleIcon />
              {t('hero.features.aiTranslation')}
            </div>
          </div>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-md">
          {/* Halo rosa del diseño: un degradado radial que se desvanece hacia
              los bordes, con el círculo punteado encima. Va detrás del recorte
              de las personas, no dentro de su imagen — así el archivo que se
              entrega es solo el recorte y el fondo lo pone el código. */}
          <div
            className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_center,theme(colors.brand.200)_0%,theme(colors.brand.100)_45%,transparent_72%)]"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 rounded-full border-2 border-dashed border-brand-200"
            aria-hidden="true"
          />

          <div className="absolute left-4 top-6 h-16 w-16 -rotate-6 sm:left-8">
            <FlagBadge emoji="🇨🇷" label={t('hero.flags.costaRica')} />
          </div>
          <div className="absolute right-2 top-1/3 h-16 w-16 rotate-6 sm:right-0">
            <FlagBadge emoji="🇪🇬" label={t('hero.flags.egypt')} />
          </div>

          {/* Recorte de las dos personas (PNG con fondo transparente). Se
              apoya en el borde inferior, como en el diseño. Mientras el archivo
              no esté, SiteImage cae al degradado de siempre —
              ver public/img/landing/README.md */}
          <div className="absolute inset-x-4 bottom-0 top-6 flex items-end justify-center">
            <SiteImage
              src="hero-pareja.webp"
              alt=""
              tone="brand"
              fit="contain"
              objectPosition="bottom"
              className="h-full w-full"
            />
          </div>

          <div className="absolute bottom-6 left-1/2 w-56 -translate-x-1/2 rounded-2xl bg-white p-3 shadow-2xl ring-1 ring-black/5">
            <p className="text-sm font-bold text-gray-900">Andrea Mendoza</p>
            <p className="text-xs text-gray-500">📍 {t('locations.sanJoseCostaRica')}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {PROFILE_TAG_KEYS.map((tagKey) => (
                <span
                  key={tagKey}
                  className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600"
                >
                  {t(`tags.${tagKey}`)}
                </span>
              ))}
            </div>
          </div>

          <SwipeActionButtons size="lg" className="absolute -bottom-6 left-1/2 -translate-x-1/2" />
        </div>
      </main>

      <HowItWorksSection />
      <AffinityFeatureSection />
      <TranslationFeatureSection />
      <StoriesSection />
      <TrustSection />
      <Footer />
    </div>
  )
}
