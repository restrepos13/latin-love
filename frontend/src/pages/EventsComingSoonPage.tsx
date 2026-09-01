import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'

// Eventos ya está construido (ver EventsPage.tsx / UserEventsPage.tsx) pero
// se deja fuera de la vista de usuarios reales hasta nueva orden — este stub
// ocupa la ruta /events mientras tanto, sin borrar el trabajo ya hecho.
export function EventsComingSoonPage() {
  return (
    <AppShell>
      <main className="mx-auto max-w-3xl p-6">
        <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-8 py-14 text-center text-white">
          <span className="text-5xl" aria-hidden>
            🎉
          </span>
          <p className="mt-4 text-xs font-bold tracking-widest text-brand-200 uppercase">Próximamente</p>
          <h1 className="mt-3 text-3xl font-extrabold">Eventos</h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-white/80">
            Estamos preparando encuentros y planes para que conozcas gente en persona. Muy pronto vas a poder verlos
            aquí.
          </p>
          <Link
            to="/discover"
            className="mt-8 inline-block rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-50"
          >
            Volver a Descubrir
          </Link>
        </div>
      </main>
    </AppShell>
  )
}
