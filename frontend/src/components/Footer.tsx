import { Link } from 'react-router-dom'
import { BrandMark } from './BrandMark'

function WhatsappIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.6-1.2A9 9 0 1 0 12 3z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M8.5 8.7c.3-.6.7-.6 1-.6h.4c.2 0 .4 0 .6.5s.7 1.6.7 1.8-.1.3-.2.5-.3.3-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.2 1.7 1.9 1.1.9 1.9 1.2 2.2 1.3.3.1.5.1.6-.1s.6-.6.7-.8.3-.2.5-.1 1.4.6 1.6.7.3.2.4.3c0 .2 0 .8-.3 1.5s-1.4 1.3-2 1.3-2.7-.1-4.9-2.1-3.4-4.4-3.6-4.9-.2-.8 0-1.4z"
        fill="currentColor"
      />
    </svg>
  )
}

function InstagramIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="17" cy="7" r="1.1" fill="currentColor" />
    </svg>
  )
}

function FacebookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M13.5 9h1.5V6.5h-1.8c-1.5 0-2.4 1-2.4 2.5V11H9.5v2.5H11v5h2.3v-5h1.7l.4-2.5h-2.1V9c0-.4.2-.6.6-.6z"
        fill="currentColor"
      />
    </svg>
  )
}

// Antes eran tres <span> inertes: se veían como enlaces legales pero no
// llevaban a ninguna parte. Cookies apunta a Privacidad hasta que exista su
// propio texto — mejor un destino real y honesto que un enlace muerto.
const LINKS: { label: string; to: string }[] = [
  { label: 'Términos y condiciones', to: '/terms' },
  { label: 'Política de privacidad', to: '/privacy' },
  { label: 'Política de cookies', to: '/privacy' },
]

export function Footer() {
  return (
    <footer className="bg-gradient-to-r from-brand-800 to-brand-900 px-6 py-10 text-white sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <BrandMark variant="light" />
          <p className="mt-2 text-sm text-white/70">Conectamos personas en diferentes continentes.</p>
        </div>

        <nav className="flex flex-col gap-2 text-sm text-white/80 sm:flex-row sm:gap-6">
          {LINKS.map((link) => (
            <Link key={link.label} to={link.to} className="hover:text-white">
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          {[
            { Icon: WhatsappIcon, label: 'WhatsApp' },
            { Icon: InstagramIcon, label: 'Instagram' },
            { Icon: FacebookIcon, label: 'Facebook' },
          ].map(({ Icon, label }) => (
            <span
              key={label}
              aria-label={label}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/40 text-white"
            >
              <Icon />
            </span>
          ))}
        </div>
      </div>

      <div className="mx-auto mt-8 max-w-6xl border-t border-white/15 pt-5 text-center text-xs text-white/60">
        © {new Date().getFullYear()} Latin-love.com. Todos los derechos reservados.
      </div>
    </footer>
  )
}
