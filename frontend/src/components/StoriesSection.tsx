import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SiteImage } from './SiteImage'

const PHOTOS = ['sand', 'rose', 'slate', 'sunset'] as const

export function StoriesSection() {
  const { t } = useTranslation('landing')

  return (
    <section className="mx-auto max-w-5xl px-6 py-16 text-center sm:px-8">
      <h2 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
        {t('stories.title.line1')}
        <br />
        <span className="text-5xl text-brand-700 sm:text-6xl">{t('stories.title.line2')}</span>
      </h2>
      <p className="mx-auto mt-5 max-w-xl text-gray-700">{t('stories.subtitle')}</p>

      <Link
        to="/register"
        className="mt-7 inline-block rounded-full bg-gradient-to-r from-brand-900 to-brand-800 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-900/20 transition hover:from-brand-800 hover:to-brand-700"
      >
        {t('stories.cta')}
      </Link>

      <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {PHOTOS.map((tone, index) => (
          <SiteImage
            key={index}
            src={`stories-${index + 1}.webp`}
            alt=""
            tone={tone}
            className="aspect-[3/4] w-full overflow-hidden rounded-2xl shadow-md"
          />
        ))}
      </div>

      <p className="mt-6 text-sm italic text-gray-500">{t('stories.tagline')}</p>
    </section>
  )
}
