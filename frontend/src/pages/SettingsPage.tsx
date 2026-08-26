import { useEffect, useState } from 'react'
import { AppShell } from '../components/AppShell'
import { useAuthStore } from '../stores/authStore'
import { getPushPermissionState, subscribeToPush, unsubscribeFromPush, type PushPermissionState } from '../lib/push'

export function SettingsPage() {
  const user = useAuthStore((state) => state.user)
  const [permission, setPermission] = useState<PushPermissionState>('default')
  const [isToggling, setIsToggling] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setPermission(getPushPermissionState())
  }, [])

  async function handleEnablePush() {
    setError(null)
    setIsToggling(true)
    try {
      const ok = await subscribeToPush()
      setPermission(getPushPermissionState())
      if (!ok) setError('No se pudo activar — revisa los permisos de notificaciones de tu navegador.')
    } catch {
      setError('No se pudo activar las notificaciones. Intenta de nuevo.')
    } finally {
      setIsToggling(false)
    }
  }

  async function handleDisablePush() {
    setIsToggling(true)
    try {
      await unsubscribeFromPush()
    } finally {
      setIsToggling(false)
    }
  }

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
        <h1 className="text-2xl font-extrabold text-gray-900">Configuración</h1>

        <section className="mt-6 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-gray-800">Notificaciones</h2>
          <p className="mt-1 text-sm text-gray-500">
            Recibe un aviso en tu navegador cuando tengas un match, un mensaje nuevo o alguien te dé
            like — incluso con la pestaña cerrada.
          </p>

          {permission === 'unsupported' && (
            <p className="mt-3 text-sm text-gray-400">Tu navegador no soporta notificaciones push.</p>
          )}
          {permission === 'denied' && (
            <p className="mt-3 text-sm text-gray-400">
              Bloqueaste las notificaciones para este sitio — actívalas desde la configuración de tu
              navegador si quieres recibirlas.
            </p>
          )}
          {permission === 'granted' && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-green-600">✓ Notificaciones activadas</span>
              <button
                type="button"
                onClick={handleDisablePush}
                disabled={isToggling}
                className="text-sm font-semibold text-gray-500 hover:text-gray-700 disabled:opacity-60"
              >
                Desactivar
              </button>
            </div>
          )}
          {permission === 'default' && (
            <button
              type="button"
              onClick={handleEnablePush}
              disabled={isToggling}
              className="mt-3 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isToggling ? 'Activando...' : 'Activar notificaciones'}
            </button>
          )}
          {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
        </section>

        <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-gray-800">Cuenta</h2>
          <dl className="mt-3 flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Correo</dt>
              <dd className="font-medium text-gray-800">{user?.email}</dd>
            </div>
            {user?.createdAt && (
              <div className="flex justify-between">
                <dt className="text-gray-500">Miembro desde</dt>
                <dd className="font-medium text-gray-800">
                  {new Date(user.createdAt).toLocaleDateString()}
                </dd>
              </div>
            )}
          </dl>
        </section>
      </main>
    </AppShell>
  )
}
