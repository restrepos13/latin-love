import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { formatLocationLabel } from '../lib/location'
import { BrandMark } from './BrandMark'
import { PhotoPlaceholder } from './PhotoPlaceholder'
import type { Profile } from '../types'

interface NavItem {
  to: string
  icon: string
  label: string
}

const NAV_ITEMS: NavItem[] = [
  { to: '/discover', icon: '✨', label: 'Descubrir' },
  { to: '/explore', icon: '🔍', label: 'Explorar' },
  { to: '/likes', icon: '❤️', label: 'Likes' },
  { to: '/matches', icon: '💬', label: 'Mensajes' },
  { to: '/profile', icon: '👤', label: 'Perfil' },
  { to: '/notifications', icon: '🔔', label: 'Notificaciones' },
  { to: '/settings', icon: '⚙️', label: 'Configuración' },
]

// Rutas del sidebar que todavía no tienen pantalla propia — se muestran tal como en el
// diseño, pero inertes (sin navegar) hasta que lleguen esas capturas.
const INERT_ROUTES = new Set(['/explore', '/likes', '/notifications', '/settings'])

interface OwnProfileSummary {
  name: string
  locationLabel: string
  photoUrl: string | null
}

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [me, setMe] = useState<OwnProfileSummary | null>(null)

  useEffect(() => {
    api
      .get<Profile | null>('/profile/me')
      .then((res) => {
        const profile = res.data
        if (!profile) return
        const primary = profile.photos.find((photo) => photo.isPrimary) ?? profile.photos[0]
        setMe({
          name: profile.name,
          locationLabel: formatLocationLabel(profile.country, profile.city),
          photoUrl: primary?.url ?? null,
        })
      })
      .catch(() => {})
  }, [])

  async function handleLogout() {
    await api.post('/auth/logout').catch(() => {})
    navigate('/login')
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="flex w-64 shrink-0 flex-col bg-brand-50 px-4 py-6">
        <NavLink to="/discover" className="px-2">
          <BrandMark />
        </NavLink>

        <nav className="mt-10 flex flex-col gap-1">
          {NAV_ITEMS.map((item) =>
            INERT_ROUTES.has(item.to) ? (
              <span
                key={item.to}
                className="flex cursor-default items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-gray-400"
              >
                <span aria-hidden>{item.icon}</span>
                {item.label}
              </span>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                    isActive ? 'bg-brand-600 text-white' : 'text-gray-700 hover:bg-white/60'
                  }`
                }
              >
                <span aria-hidden>{item.icon}</span>
                {item.label}
              </NavLink>
            ),
          )}
        </nav>

        <div className="mt-auto flex flex-col gap-3 pt-6">
          {me && (
            <div className="flex items-center gap-3 px-2">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
                {me.photoUrl ? (
                  <img src={me.photoUrl} alt={me.name} className="h-full w-full object-cover" />
                ) : (
                  <PhotoPlaceholder tone="brand" className="h-full w-full" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900">{me.name}</p>
                {me.locationLabel && (
                  <p className="truncate text-xs text-gray-500">{me.locationLabel}</p>
                )}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-left text-sm font-medium text-gray-500 hover:bg-white/60"
          >
            <span aria-hidden>⏻</span>
            Cerrar Sesión
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
