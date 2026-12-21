import { useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore'
import { BrandMark } from '../BrandMark'

interface AdminNavItem {
  to: string
  icon: string
  label: string
  /** Si es true, solo se incluye para el rol con acceso completo. */
  restricted?: boolean
}

interface AdminNavGroup {
  title: string
  items: AdminNavItem[]
}

// La navegación se arma por áreas de trabajo, no por permisos: quien entra ve
// un panel coherente y completo para lo que puede hacer.
//
// REGLA IMPORTANTE: nada en esta interfaz debe insinuar que existe otro nivel
// de acceso por encima. Los elementos marcados `restricted` simplemente NO se
// renderizan para quien no los tiene — no se muestran en gris, ni con candado,
// ni con un texto de "requiere permisos". Un grupo que se queda sin elementos
// desaparece entero, para que tampoco quede un encabezado huérfano delatando
// que ahí debería haber algo.
const NAV_GROUPS: AdminNavGroup[] = [
  {
    title: 'Moderación',
    items: [
      { to: '/admin', icon: '📊', label: 'Resumen' },
      { to: '/admin/analytics', icon: '📈', label: 'Analíticas' },
      { to: '/admin/reports', icon: '🚩', label: 'Reportes' },
      { to: '/admin/support', icon: '🆘', label: 'Modo de asistencia', restricted: true },
      { to: '/admin/users', icon: '🧑', label: 'Cuentas' },
      { to: '/admin/account-claims', icon: '📨', label: 'Reclamaciones de cuenta' },
      { to: '/admin/banned-words', icon: '🚫', label: 'Palabras prohibidas', restricted: true },
    ],
  },
  {
    title: 'Contenido',
    items: [
      { to: '/admin/events', icon: '📅', label: 'Eventos' },
      { to: '/admin/campaigns', icon: '📣', label: 'Campañas' },
    ],
  },
  {
    title: 'Personajes IA',
    items: [
      { to: '/admin/npcs', icon: '💗', label: 'Personaje destacado' },
      { to: '/admin/npc-conversations', icon: '💌', label: 'Conversaciones' },
      { to: '/admin/decorative-bots', icon: '🎭', label: 'Perfiles de ambiente', restricted: true },
      { to: '/admin/image-gen', icon: '🖼️', label: 'Generar imágenes', restricted: true },
      { to: '/admin/handoffs', icon: '📤', label: 'Traspasos', restricted: true },
    ],
  },
  {
    title: 'Sistema',
    items: [
      { to: '/admin/2fa', icon: '🔐', label: 'Mi seguridad' },
      { to: '/admin/staff', icon: '🔑', label: 'Cuentas de equipo', restricted: true },
      { to: '/admin/audit-log', icon: '📜', label: 'Auditoría', restricted: true },
      { to: '/admin/settings', icon: '⚙️', label: 'Configuración', restricted: true },
      { to: '/admin/legal', icon: '📄', label: 'Términos y Privacidad', restricted: true },
      { to: '/admin/audit', icon: '🩺', label: 'Diagnóstico con IA', restricted: true },
      { to: '/admin/ai-usage', icon: '💳', label: 'Gasto de IA', restricted: true },
      { to: '/admin/bugs', icon: '🐛', label: 'Errores', restricted: true },
    ],
  },
]

export function AdminShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const hasFullAccess = user?.role === 'DEV'

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.restricted || hasFullAccess),
  })).filter((group) => group.items.length > 0)

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  const navContent = (
    <nav className="flex flex-col gap-6">
      {groups.map((group) => (
        <div key={group.title}>
          <p className="px-3 text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
            {group.title}
          </p>
          <div className="mt-1.5 flex flex-col gap-0.5">
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/admin'}
                onClick={() => setIsMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-100'
                  }`
                }
              >
                <span aria-hidden>{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  )

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-gray-200 bg-white px-3 py-5 lg:flex">
        <div className="px-3">
          <BrandMark className="text-lg" />
          <p className="mt-1 text-[0.68rem] font-bold tracking-widest text-brand-600 uppercase">
            Panel interno
          </p>
        </div>

        <div className="mt-7 flex-1">{navContent}</div>

        <div className="mt-6 border-t border-gray-100 pt-4">
          <p className="truncate px-3 text-xs text-gray-500">{user?.email}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-gray-500 hover:bg-gray-100"
          >
            <span aria-hidden>⏻</span>
            Cerrar sesión
          </button>
        </div>
      </aside>

      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 lg:hidden">
        <div>
          <BrandMark className="text-base" />
        </div>
        <button
          type="button"
          onClick={() => setIsMenuOpen((open) => !open)}
          aria-expanded={isMenuOpen}
          aria-label="Menú"
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700"
        >
          ☰
        </button>
      </header>

      {isMenuOpen && (
        <>
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setIsMenuOpen(false)}
            className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          />
          <div className="fixed top-14 right-0 bottom-0 z-50 w-72 overflow-y-auto bg-white px-3 py-5 shadow-xl lg:hidden">
            {navContent}
            <div className="mt-6 border-t border-gray-100 pt-4">
              <p className="truncate px-3 text-xs text-gray-500">{user?.email}</p>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-gray-500 hover:bg-gray-100"
              >
                <span aria-hidden>⏻</span>
                Cerrar sesión
              </button>
            </div>
          </div>
        </>
      )}

      <div className="min-w-0 flex-1 pt-14 lg:pt-0">{children}</div>
    </div>
  )
}
