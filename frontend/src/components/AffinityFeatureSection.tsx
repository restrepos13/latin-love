import { useTranslation } from 'react-i18next'
import { ProfilePreviewCard } from './ProfilePreviewCard'

interface Interest {
  emoji: string
  key: string
}

const INTERESTS: Interest[] = [
  { emoji: '🎵', key: 'music' },
  { emoji: '✈️', key: 'travel' },
  { emoji: '🍽️', key: 'romanticDinner' },
  { emoji: '🎬', key: 'movies' },
  { emoji: '🐶', key: 'pets' },
  { emoji: '⚽', key: 'football' },
  { emoji: '📚', key: 'books' },
  { emoji: '🎮', key: 'gaming' },
]

// Contrarrota respecto al padre (que sí está inclinado) para que los botones
// queden derechos sobre la esquina de la tarjeta, como en el diseño.
function CardActions({ counterRotate }: { counterRotate: string }) {
  return (
    <div className={`absolute -right-4 -bottom-4 flex flex-col items-center gap-2 ${counterRotate}`}>
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm text-gray-400 shadow-lg ring-1 ring-black/5">
        ✕
      </div>
      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-base text-white shadow-lg shadow-brand-600/30">
        💘
      </div>
    </div>
  )
}

// Misma afinidad real que calcula computeAffinityPercentage (profile.router.ts)
// para "Afinidad de Cupido": 87% cae en el rango "muy Alta" (>=85), no es un
// número decorativo inventado para el marketing.
export function AffinityFeatureSection() {
  const { t } = useTranslation('landing')

  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:px-8">
      <div className="grid grid-cols-1 items-center gap-16 lg:grid-cols-2">
        <div>
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
            {t('affinity.title.line1')}
            <br />
            {t('affinity.title.linePrefix')}{' '}
            <span className="text-brand-700">{t('affinity.title.highlight')}</span>
          </h2>
          <p className="mt-5 max-w-md text-gray-600">{t('affinity.subtitle')}</p>

          <div className="mt-6 flex flex-wrap gap-2.5">
            {INTERESTS.map((interest) => (
              <span
                key={interest.key}
                className="flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm"
              >
                <span aria-hidden>{interest.emoji}</span>
                {t(`affinity.interests.${interest.key}`)}
              </span>
            ))}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md py-8">
          <div
            className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-brand-200"
            aria-hidden="true"
          />

          <div className="relative flex items-center justify-center gap-8">
            <div className="relative -rotate-6">
              <ProfilePreviewCard
                name="Mohamed Ibrahim"
                photo="perfil-mohamed.webp"
                location={t('locations.cairoEgypt')}
                tags={[t('tags.music')]}
                tone="slate"
                className="relative h-60 w-44"
              />
              <CardActions counterRotate="rotate-6" />
            </div>

            <div className="relative rotate-6">
              <ProfilePreviewCard
                name="Andrea Mendoza"
                photo="perfil-andrea.webp"
                location={t('locations.sanJoseCostaRica')}
                tags={[t('tags.photography')]}
                tone="brand"
                className="relative h-60 w-44"
              />
              <CardActions counterRotate="-rotate-6" />
            </div>

            <div className="absolute left-1/2 top-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-white text-center shadow-2xl ring-1 ring-black/5">
              <p className="text-2xl font-extrabold text-gray-900">87%</p>
              <p className="text-[11px] font-bold text-brand-600">{t('affinity.badge.veryHigh')}</p>
              <p className="text-[9px] text-gray-400">{t('affinity.badge.commonInterests')}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
