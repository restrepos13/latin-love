import { Link } from 'react-router-dom'
import { SiteImage } from './SiteImage'

const PHOTOS = ['sand', 'rose', 'slate', 'sunset'] as const

export function StoriesSection() {
  return (
    <section className="mx-auto max-w-5xl px-6 py-16 text-center sm:px-8">
      <h2 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
        Conoce a alguien.
        <br />
        <span className="text-5xl text-brand-700 sm:text-6xl">Descubre un mundo.</span>
      </h2>
      <p className="mx-auto mt-5 max-w-xl text-gray-700">
        Comparte tus experiencias, descubre nuevas costumbres y encuentra cosas que quizás nunca
        imaginaste tener en común.
      </p>

      <Link
        to="/register"
        className="mt-7 inline-block rounded-full bg-gradient-to-r from-brand-900 to-brand-800 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-900/20 transition hover:from-brand-800 hover:to-brand-700"
      >
        Únete Ahora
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

      <p className="mt-6 text-sm italic text-gray-500">Historias diferentes, conexiones reales.</p>
    </section>
  )
}
