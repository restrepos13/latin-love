import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import { useToastStore } from '../stores/toastStore'
import type { BlockedUser, Profile } from '../types'

function VerificationRow({
  icon,
  label,
  detail,
  isVerified,
  action,
}: {
  icon: string
  label: string
  detail: string
  isVerified: boolean
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-3">
      <div className="flex items-start gap-3">
        <span className="text-lg">{icon}</span>
        <div>
          <p className="text-sm font-semibold text-gray-800">{label}</p>
          <p className="text-xs text-gray-500">{detail}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            isVerified ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
          }`}
        >
          {isVerified ? 'Verificado' : 'Sin verificar'}
        </span>
        {action}
      </div>
    </div>
  )
}

export function SecurityPage() {
  const user = useAuthStore((state) => state.user)
  const pushToast = useToastStore((state) => state.push)

  const [blocked, setBlocked] = useState<BlockedUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [unblockingId, setUnblockingId] = useState<string | null>(null)
  const [requireVerifiedMatches, setRequireVerifiedMatches] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        const [blocksResponse, profileResponse] = await Promise.all([
          api.get<BlockedUser[]>('/blocks'),
          api.get<Profile | null>('/profile/me'),
        ])
        setBlocked(blocksResponse.data)
        if (profileResponse.data) setRequireVerifiedMatches(profileResponse.data.requireVerifiedMatches)
      } finally {
        setIsLoading(false)
      }
    }
    void load()
  }, [])

  async function unblock(blockedUserId: string) {
    setUnblockingId(blockedUserId)
    try {
      await api.delete(`/blocks/${blockedUserId}`)
      setBlocked((current) => current.filter((item) => item.blockedUserId !== blockedUserId))
      pushToast({ title: 'Desbloqueado', body: 'Esa persona puede volver a aparecerte.' })
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: 'No se pudo desbloquear', body: message ?? 'Intenta de nuevo.' })
    } finally {
      setUnblockingId(null)
    }
  }

  const hasPhone = Boolean(user?.phone)

  return (
    <AppShell>
      <main className="mx-auto max-w-2xl p-6">
        <div className="flex items-center gap-3">
          <Link
            to="/advanced-features"
            aria-label="Volver"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            ←
          </Link>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500 text-lg text-white">
            🛡️
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">Seguridad y verificación</h1>
            <p className="text-sm text-gray-500">Protege tu identidad y verifica tu perfil.</p>
          </div>
        </div>

        <section className="mt-6 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-800">Mi verificación</h2>
          <p className="mt-1 text-xs text-gray-500">
            Un perfil verificado da más confianza y puede aparecerle a más gente.
          </p>

          <div className="mt-2 divide-y divide-gray-100">
            <VerificationRow
              icon="✉️"
              label="Correo electrónico"
              detail={user?.email ?? 'Sin correo'}
              // emailVerified puede no venir en sesiones viejas guardadas antes
              // de que el endpoint lo devolviera: se asume verificado porque
              // iniciar sesión ya lo exige.
              isVerified={user?.emailVerified ?? true}
            />
            <VerificationRow
              icon="📱"
              label="Teléfono"
              detail={hasPhone ? 'Número confirmado por SMS' : 'Todavía no has agregado un número'}
              isVerified={hasPhone}
              action={
                <Link
                  to="/settings"
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  {hasPhone ? 'Cambiar' : 'Verificar'}
                </Link>
              }
            />
          </div>
        </section>

        <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-800">Con quién me cruzo</h2>
          <p className="mt-1 text-xs text-gray-500">
            {requireVerifiedMatches
              ? 'Ahora solo te mostramos perfiles con el correo verificado.'
              : 'Puedes pedir que solo te mostremos perfiles verificados.'}
          </p>
          <Link
            to="/discover"
            className="mt-3 inline-block rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            Ajustar en Filtros avanzados
          </Link>
        </section>

        <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-gray-800">Personas bloqueadas</h2>
          <p className="mt-1 text-xs text-gray-500">
            No pueden escribirte ni aparecerte, y tú tampoco a ellas.
          </p>

          {isLoading ? (
            <p className="mt-3 text-sm text-gray-400">Cargando...</p>
          ) : blocked.length === 0 ? (
            <p className="mt-3 text-sm text-gray-400">No has bloqueado a nadie.</p>
          ) : (
            <ul className="mt-3 divide-y divide-gray-100">
              {blocked.map((item) => (
                <li key={item.blockedUserId} className="flex items-center justify-between gap-3 py-3">
                  <span className="text-sm text-gray-800">{item.name}</span>
                  <button
                    type="button"
                    onClick={() => void unblock(item.blockedUserId)}
                    disabled={unblockingId === item.blockedUserId}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                  >
                    {unblockingId === item.blockedUserId ? 'Desbloqueando...' : 'Desbloquear'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-4 rounded-xl bg-teal-50 p-5">
          <h2 className="text-sm font-semibold text-teal-900">Recuerda</h2>
          <ul className="mt-2 space-y-1.5 text-xs text-teal-900/80">
            <li>• Nunca compartas datos bancarios ni contraseñas por el chat.</li>
            <li>• Los números de teléfono se bloquean en los mensajes a propósito.</li>
            <li>• Si alguien te incomoda, puedes reportarlo o bloquearlo desde su perfil.</li>
          </ul>
        </section>
      </main>
    </AppShell>
  )
}
