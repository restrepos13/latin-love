import { Link } from 'react-router-dom'
import { PhotoPlaceholder } from '../components/PhotoPlaceholder'
import { SwipeActionButtons } from '../components/SwipeActionButtons'
import { HowItWorksSection } from '../components/HowItWorksSection'
import { TranslationFeatureSection } from '../components/TranslationFeatureSection'
import { StoriesSection } from '../components/StoriesSection'
import { TrustSection } from '../components/TrustSection'
import { Footer } from '../components/Footer'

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

const PROFILE_TAGS = ['Música', 'Fotografía', 'Arte', 'Diseño']

export function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6 sm:px-8">
        <div className="flex items-center gap-2">
          <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 20.2S3 14.6 3 8.6A5 5 0 0 1 12 5a5 5 0 0 1 9 3.6c0 6-9 11.6-9 11.6z"
              className="fill-brand-600"
            />
          </svg>
          <span className="text-xl font-extrabold tracking-tight text-gray-900">Latin-love.com</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/login"
            className="rounded-full bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
          >
            Inicia sesión
          </Link>
          <Link
            to="/register"
            className="rounded-full bg-brand-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-800"
          >
            Regístrate
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-16 px-6 py-10 sm:px-8 lg:grid-cols-2 lg:py-20">
        <div>
          <h1 className="text-balance text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
            Tu próxima conexión puede estar{' '}
            <span className="bg-gradient-to-r from-brand-600 to-brand-800 bg-clip-text text-transparent">
              al otro lado del mundo.
            </span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-gray-600">
            Conoce personas de Latinoamérica, encuentra gustos en común y conversa sin barreras de
            idioma gracias a nuestra IA de traducción en tiempo real.
          </p>

          <Link
            to="/register"
            className="mt-8 inline-block rounded-full bg-gradient-to-r from-brand-900 to-brand-800 px-8 py-3.5 text-base font-semibold text-white shadow-lg shadow-brand-900/20 transition hover:from-brand-800 hover:to-brand-700"
          >
            Empieza a conectar
          </Link>

          <div className="mt-10 flex flex-wrap gap-x-8 gap-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <CheckIcon />
              Perfiles reales
            </div>
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <HeartIcon />
              Gustos en común
            </div>
            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <SparkleIcon />
              IA traducción
            </div>
          </div>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-md">
          <div
            className="absolute inset-0 rounded-full border-2 border-dashed border-brand-200"
            aria-hidden="true"
          />

          <div className="absolute left-4 top-6 h-16 w-16 -rotate-6 sm:left-8">
            <FlagBadge emoji="🇨🇷" label="Costa Rica" />
          </div>
          <div className="absolute right-2 top-1/3 h-16 w-16 rotate-6 sm:right-0">
            <FlagBadge emoji="🇪🇬" label="Egipto" />
          </div>

          {/* Placeholder photos — swap for real <img> tags when available */}
          <div className="absolute inset-x-10 bottom-16 top-16 flex items-end gap-3 sm:inset-x-14">
            <PhotoPlaceholder tone="brand" className="h-[78%] w-1/2 overflow-hidden rounded-3xl shadow-xl" />
            <PhotoPlaceholder tone="slate" className="h-full w-1/2 overflow-hidden rounded-3xl shadow-xl" />
          </div>

          <div className="absolute bottom-6 left-1/2 w-56 -translate-x-1/2 rounded-2xl bg-white p-3 shadow-2xl ring-1 ring-black/5">
            <p className="text-sm font-bold text-gray-900">Andrea Mendoza</p>
            <p className="text-xs text-gray-500">📍 San José, Costa Rica</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {PROFILE_TAGS.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <SwipeActionButtons size="lg" className="absolute -bottom-6 left-1/2 -translate-x-1/2" />
        </div>
      </main>

      <HowItWorksSection />
      <TranslationFeatureSection />
      <StoriesSection />
      <TrustSection />
      <Footer />
    </div>
  )
}
