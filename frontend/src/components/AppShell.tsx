import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { getSocket } from '../lib/socket'
import { formatLocationLabel } from '../lib/location'
import { useAuthStore } from '../stores/authStore'
import { useToastStore } from '../stores/toastStore'
import { BrandMark } from './BrandMark'
import { PhotoPlaceholder } from './PhotoPlaceholder'
import { ToastStack } from './Toast'
import type { AppNotification, Profile } from '../types'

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
  { to: '/community', icon: '👥', label: 'Comunidad' },
  { to: '/events', icon: '🎉', label: 'Eventos' },
  { to: '/advanced-features', icon: '💡', label: 'Funciones Avanzadas' },
  { to: '/settings', icon: '⚙️', label: 'Configuración' },
]

// Rutas del sidebar que todavía no tienen pantalla propia — se muestran tal como en el
// diseño, pero inertes (sin navegar) hasta que lleguen esas capturas.
const INERT_ROUTES = new Set<string>()

interface OwnProfileSummary {
  name: string
  locationLabel: string
  photoUrl: string | null
}

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const accessToken = useAuthStore((state) => state.accessToken)
  const storeLogout = useAuthStore((state) => state.logout)
  const pushToast = useToastStore((state) => state.push)
  const [me, setMe] = useState<OwnProfileSummary | null>(null)
  const [unreadCount, setUnreadCount] = useState(0)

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

  // Se re-sincroniza en cada navegación (no solo al montar) para que, si el
  // usuario marca notificaciones como leídas en /notifications, el número acá
  // no se quede desactualizado hasta el próximo evento de socket.
  useEffect(() => {
    api
      .get<{ count: number }>('/notifications/unread-count')
      .then((res) => setUnreadCount(res.data.count))
      .catch(() => {})
  }, [location.pathname])

  useEffect(() => {
    const socket = getSocket(accessToken)
    if (!socket) return

    function handleNotification(notification: AppNotification) {
      setUnreadCount((current) => current + 1)
      pushToast({ title: notification.title, body: notification.body, linkPath: notification.linkPath ?? undefined })
    }

    socket.on('notification:new', handleNotification)
    return () => {
      socket.off('notification:new', handleNotification)
    }
  }, [accessToken, pushToast])

  async function handleLogout() {
    // Antes llamaba directo a /auth/logout sin pasar por el store — la cookie de
    // refresh se borraba, pero accessToken/user se quedaban en memoria (y en
    // localStorage vía zustand/persist), así que el socket y cualquier pestaña
    // abierta seguían actuando como si la sesión siguiera activa.
    await storeLogout()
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
                {({ isActive }) => (
                  <>
                    <span aria-hidden>{item.icon}</span>
                    {item.label}
                    {item.to === '/notifications' && unreadCount > 0 && (
                      <span
                        className={`ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${
                          isActive ? 'bg-white text-brand-600' : 'bg-brand-600 text-white'
                        }`}
                      >
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </>
                )}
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
      <ToastStack />
    </div>
  )
}
