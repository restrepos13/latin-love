import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import type { Role } from '../types'

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const accessToken = useAuthStore((state) => state.accessToken)
  const user = useAuthStore((state) => state.user)

  if (accessToken && !user) {
    return <div className="p-6 text-gray-500">Cargando...</div>
  }

  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/discover" replace />
  }

  return <>{children}</>
}
