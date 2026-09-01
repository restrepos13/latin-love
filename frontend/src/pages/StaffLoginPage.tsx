import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useAuthStore } from '../stores/authStore'

// Solo se llega acá tocando 5 veces el logo en /login (ver LoginPage.tsx) — no hay ningún
// link público hacia esta ruta. Deliberadamente NO usa la marca/paleta rosa del dating app:
// la separación visual es parte del pedido, no solo la ruta oculta.
export function StaffLoginPage() {
  const navigate = useNavigate()
  const staffLogin = useAuthStore((state) => state.staffLogin)
  const fetchMe = useAuthStore((state) => state.fetchMe)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      // El backend ya verifica el rol antes de emitir cualquier token — si la
      // llamada tiene éxito, la cuenta es ADMIN o DEV, no hace falta
      // comprobarlo de nuevo ni tener un logout de respaldo acá.
      await staffLogin(email, password)
      await fetchMe()
      navigate('/admin')
    } catch (err) {
      // El backend manda estos mensajes en inglés para logs, no para
      // mostrárselos a la persona — de ahí el mapeo explícito en vez de
      // reenviar `message` tal cual.
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      if (message === 'Account suspended') {
        setError('Esta cuenta está suspendida.')
      } else if (typeof message === 'string' && message.startsWith('Too many failed attempts')) {
        setError('Demasiados intentos fallidos. Intenta de nuevo en unos minutos.')
      } else {
        setError('Credenciales incorrectas.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-slate-800 p-8">
        <p className="text-center text-xs font-semibold tracking-widest text-slate-500 uppercase">
          Latin-love.com
        </p>
        <h1 className="mt-1 text-center text-xl font-bold text-slate-100">Acceso administrativo</h1>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <input
            type="email"
            required
            placeholder="Correo"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="rounded-lg border border-slate-600 bg-slate-900 px-4 py-2 text-slate-100 placeholder:text-slate-500 focus:border-slate-400 focus:outline-none"
          />
          <input
            type="password"
            required
            placeholder="Contraseña"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="rounded-lg border border-slate-600 bg-slate-900 px-4 py-2 text-slate-100 placeholder:text-slate-500 focus:border-slate-400 focus:outline-none"
          />

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-slate-100 px-4 py-2 font-semibold text-slate-900 hover:bg-white disabled:opacity-60"
          >
            {isSubmitting ? 'Verificando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  )
}
