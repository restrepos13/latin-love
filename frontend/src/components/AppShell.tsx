import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { getSocket } from '../lib/socket'
import { formatLocationLabel } from '../lib/location'
import { useAuthStore } from '../stores/authStore'
import { useToastStore } from '../stores/toastStore'
import { useNotificationsStore } from '../stores/notificationsStore'
import { BrandMark } from './BrandMark'
import { PhotoPlaceholder } from './PhotoPlaceholder'
import { LanguageSwitcher } from './LanguageSwitcher'
import { ToastStack } from './Toast'
import type { AppNotification, Profile } from '../types'

interface NavItem {
  to: string
  icon: string
  labelKey: string
}

const NAV_ITEMS: NavItem[] = [
  { to: '/discover', icon: '✨', labelKey: 'nav.discover' },
  { to: '/explore', icon: '🔍', labelKey: 'nav.explore' },
  { to: '/likes', icon: '❤️', labelKey: 'nav.likes' },
  { to: '/matches', icon: '💬', labelKey: 'nav.matches' },
  { to: '/profile', icon: '👤', labelKey: 'nav.profile' },
  { to: '/notifications', icon: '🔔', labelKey: 'nav.notifications' },
  { to: '/community', icon: '👥', labelKey: 'nav.community' },
  { to: '/events', icon: '🎉', labelKey: 'nav.events' },
  { to: '/advanced-features', icon: '💡', labelKey: 'nav.advancedFeatures' },
  { to: '/settings', icon: '⚙️', labelKey: 'nav.settings' },
]

// Rutas del sidebar marcadas como "Próximamente" a propósito (la pantalla ya
// existe o existió, pero se decidió no mostrarla todavía) — no navegan, solo
// avisan con el mismo toast que el resto de funciones en preparación.
const INERT_ROUTES = new Set<string>(['/events'])

// En móvil la barra lateral de 256px no cabe (dejaba ~134px para toda la app),
// así que se esconde y estas cuatro rutas pasan a una barra inferior, que es
// donde el pulgar llega sin estirarse. El resto del menú vive detrás de "Más":
// son pantallas de consulta, no el uso diario.
const MOBILE_PRIMARY = new Set(['/discover', '/explore', '/likes', '/matches'])

interface OwnProfileSummary {
  name: string
  locationLabel: string
  photoUrl: string | null
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const location = useLocation()
  const accessToken = useAuthStore((state) => state.accessToken)
  const storeLogout = useAuthStore((state) => state.logout)
  const pushToast = useToastStore((state) => state.push)
  const [me, setMe] = useState<OwnProfileSummary | null>(null)
  const unreadCount = useNotificationsStore((state) => state.unreadCount)
  const setUnreadCount = useNotificationsStore((state) => state.setUnreadCount)
  const incrementUnreadCount = useNotificationsStore((state) => state.incrementUnreadCount)
  // Hoja inferior de móvil con el resto del menú. Solo existe por debajo de lg.
  const [isMoreOpen, setIsMoreOpen] = useState(false)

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
      incrementUnreadCount()
      pushToast({ title: notification.title, body: notification.body, linkPath: notification.linkPath ?? undefined })
    }

    socket.on('notification:new', handleNotification)
    return () => {
      socket.off('notification:new', handleNotification)
    }
  }, [accessToken, pushToast, incrementUnreadCount])

  async function handleLogout() {
    // Antes llamaba directo a /auth/logout sin pasar por el store — la cookie de
    // refresh se borraba, pero accessToken/user se quedaban en memoria (y en
    // localStorage vía zustand/persist), así que el socket y cualquier pestaña
    // abierta seguían actuando como si la sesión siguiera activa.
    await storeLogout()
    navigate('/login')
  }

  const primaryItems = NAV_ITEMS.filter((item) => MOBILE_PRIMARY.has(item.to))
  const secondaryItems = NAV_ITEMS.filter((item) => !MOBILE_PRIMARY.has(item.to))

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="hidden w-64 shrink-0 flex-col bg-brand-50 px-4 py-6 lg:flex">
        <NavLink to="/discover" className="px-2">
          <BrandMark />
        </NavLink>

        <nav className="mt-14 flex flex-col gap-1">
          {NAV_ITEMS.map((item) =>
            INERT_ROUTES.has(item.to) ? (
              <button
                key={item.to}
                type="button"
                onClick={() =>
                  pushToast({ title: t('comingSoon.title'), body: t('comingSoon.body', { feature: t(item.labelKey) }) })
                }
                className="flex items-center gap-3 rounded-xl px-4 py-3 text-start text-sm font-medium text-gray-400 hover:bg-white/40"
              >
                <span aria-hidden>{item.icon}</span>
                {t(item.labelKey)}
              </button>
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
                    {t(item.labelKey)}
                    {item.to === '/notifications' && unreadCount > 0 && (
                      <span
                        className={`ms-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${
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
                  <img src={me.photoUrl} alt={me.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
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
          <LanguageSwitcher className="mx-2" />
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-start text-sm font-medium text-gray-500 hover:bg-white/60"
          >
            <span aria-hidden>⏻</span>
            {t('logout')}
          </button>
        </div>
      </aside>

      {/* Barra superior de móvil: la marca y el acceso a la cuenta, que en
          escritorio viven en la barra lateral escondida. */}
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between border-b border-brand-100 bg-brand-50/95 px-4 py-3 backdrop-blur lg:hidden">
        <NavLink to="/discover" aria-label={t('home')}>
          <BrandMark />
        </NavLink>
        {me && (
          <div className="h-9 w-9 overflow-hidden rounded-full">
            {me.photoUrl ? (
              <img src={me.photoUrl} alt={me.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            ) : (
              <PhotoPlaceholder tone="brand" className="h-full w-full" />
            )}
          </div>
        )}
      </header>

      {/* pt-16 deja sitio a la barra superior fija y pb-20 a la inferior, para
          que ningún contenido quede tapado. El padding extra de safe-area evita
          que la barra inferior choque con el indicador de gestos del iPhone. */}
      <div className="min-w-0 flex-1 pt-16 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pt-0 lg:pb-0">
        {children}
      </div>

      {isMoreOpen && (
        <>
          <button
            type="button"
            aria-label={t('closeMenu')}
            onClick={() => setIsMoreOpen(false)}
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          />
          <div className="fixed inset-x-0 bottom-0 z-50 max-h-[75vh] overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-xl lg:hidden">
            <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-gray-300" />
            <div className="flex justify-end px-3 pt-2">
              <LanguageSwitcher className="bg-gray-100" />
            </div>
            <nav className="flex flex-col p-3">
              {secondaryItems.map((item) =>
                INERT_ROUTES.has(item.to) ? (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => {
                      setIsMoreOpen(false)
                      pushToast({ title: t('comingSoon.title'), body: t('comingSoon.body', { feature: t(item.labelKey) }) })
                    }}
                    className="flex items-center gap-3 rounded-xl px-4 py-3 text-start text-base font-medium text-gray-400"
                  >
                    <span aria-hidden>{item.icon}</span>
                    {t(item.labelKey)}
                  </button>
                ) : (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setIsMoreOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-4 py-3 text-base font-medium ${
                        isActive ? 'bg-brand-600 text-white' : 'text-gray-700'
                      }`
                    }
                  >
                    <span aria-hidden>{item.icon}</span>
                    {t(item.labelKey)}
                    {item.to === '/notifications' && unreadCount > 0 && (
                      <span className="ms-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </NavLink>
                ),
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-3 rounded-xl px-4 py-3 text-start text-base font-medium text-gray-500"
              >
                <span aria-hidden>⏻</span>
                {t('logout')}
              </button>
            </nav>
          </div>
        </>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-stretch border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {primaryItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center justify-center gap-0.5 py-2.5 text-[0.68rem] font-medium ${
                isActive ? 'text-brand-600' : 'text-gray-500'
              }`
            }
          >
            <span aria-hidden className="text-lg leading-none">
              {item.icon}
            </span>
            {t(item.labelKey)}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setIsMoreOpen((open) => !open)}
          aria-expanded={isMoreOpen}
          className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2.5 text-[0.68rem] font-medium ${
            isMoreOpen ? 'text-brand-600' : 'text-gray-500'
          }`}
        >
          <span aria-hidden className="text-lg leading-none">
            ☰
          </span>
          {t('more')}
          {/* Notificaciones vive dentro de "Más", así que el contador se
              muestra acá o no se vería nunca en móvil. */}
          {unreadCount > 0 && (
            <span className="absolute top-1.5 end-[22%] h-2 w-2 rounded-full bg-brand-600" />
          )}
        </button>
      </nav>

      <ToastStack />
    </div>
  )
}
