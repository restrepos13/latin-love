import { NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-2 py-2 text-sm font-medium sm:px-3 ${
    isActive ? 'bg-brand-500 text-white' : 'text-gray-600 hover:bg-brand-50'
  }`

interface NavItemProps {
  icon: string
  label: string
}

function NavLabel({ icon, label }: NavItemProps) {
  return (
    <>
      <span aria-hidden className="sm:hidden">
        {icon}
      </span>
      <span className="hidden sm:inline">{label}</span>
    </>
  )
}

export function Navbar() {
  const navigate = useNavigate()
  const logout = useAuthStore((state) => state.logout)
  const user = useAuthStore((state) => state.user)
  const canModerate = user?.role === 'ADMIN' || user?.role === 'DEV'

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <nav className="flex items-center justify-between border-b border-gray-200 bg-white px-3 py-3 sm:px-4">
      <span className="shrink-0 whitespace-nowrap text-base font-bold text-brand-600 sm:text-lg">
        Latin Love
      </span>
      <div className="flex items-center gap-1 sm:gap-2">
        <NavLink to="/discover" className={linkClass} aria-label="Discover">
          <NavLabel icon="🔥" label="Discover" />
        </NavLink>
        <NavLink to="/matches" className={linkClass} aria-label="Matches">
          <NavLabel icon="💬" label="Matches" />
        </NavLink>
        <NavLink to="/profile" className={linkClass} aria-label="Profile">
          <NavLabel icon="👤" label="Profile" />
        </NavLink>
        {canModerate && (
          <NavLink to="/admin" className={linkClass} aria-label="Admin">
            <NavLabel icon="🛠️" label="Admin" />
          </NavLink>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="px-2 py-2 text-sm font-medium text-gray-500 hover:text-brand-600 sm:px-3"
          aria-label="Logout"
        >
          <NavLabel icon="⎋" label="Logout" />
        </button>
      </div>
    </nav>
  )
}
