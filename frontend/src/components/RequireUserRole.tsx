import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'

export function RequireUserRole({ children }: { children: ReactNode }) {
  const accessToken = useAuthStore((state) => state.accessToken)
  const user = useAuthStore((state) => state.user)

  if (accessToken && !user) {
    return <div className="p-6 text-gray-500">Cargando...</div>
  }

  if (user && user.role !== 'USER') {
    return <Navigate to="/admin" replace />
  }

  return <>{children}</>
}
