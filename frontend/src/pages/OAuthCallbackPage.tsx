import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../stores/authStore'
import { resolvePostAuthPath } from '../lib/postAuthRedirect'

export function OAuthCallbackPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const setToken = useAuthStore((state) => state.setToken)

  useEffect(() => {
    const token = searchParams.get('token')
    if (token) {
      setToken(token)
      resolvePostAuthPath().then((path) => navigate(path, { replace: true }))
    } else {
      navigate('/login', { replace: true })
    }
  }, [searchParams, setToken, navigate])

  return (
    <div className="flex min-h-screen items-center justify-center text-gray-500">
      Conectando tu cuenta...
    </div>
  )
}
