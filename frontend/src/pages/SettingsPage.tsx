import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { AppShell } from '../components/AppShell'
import { OtpInputs } from '../components/OtpInputs'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import { getPushPermissionState, subscribeToPush, unsubscribeFromPush, type PushPermissionState } from '../lib/push'

function maskPhone(phone: string): string {
  return phone.length > 4 ? `${phone.slice(0, -4).replace(/\d/g, '•')}${phone.slice(-4)}` : phone
}

export function SettingsPage() {
  const user = useAuthStore((state) => state.user)
  const fetchMe = useAuthStore((state) => state.fetchMe)
  const logout = useAuthStore((state) => state.logout)

  const [isEditingPhone, setIsEditingPhone] = useState(false)
  const [phoneInput, setPhoneInput] = useState('')
  const [phoneStep, setPhoneStep] = useState<'input' | 'code'>('input')
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [isSendingCode, setIsSendingCode] = useState(false)
  const [isVerifyingCode, setIsVerifyingCode] = useState(false)
  const [devPhoneCode, setDevPhoneCode] = useState<string | null>(null)
  // Apagado por defecto hasta que Twilio esté configurado (ver
  // settingsCatalog.ts) — así nadie ve un botón que solo puede fallar.
  const [phoneVerificationEnabled, setPhoneVerificationEnabled] = useState(false)

  const [isDeleting, setIsDeleting] = useState(false)
  const [isDeletingNow, setIsDeletingNow] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState<string | null>(null)

  async function deleteAccount() {
    setDeleteError(null)
    setIsDeletingNow(true)
    try {
      // axios manda body en DELETE solo vía `data`.
      await api.delete('/profile/me', { data: { password: deletePassword } })
      // La cuenta ya no existe: se limpia la sesión local y se sale del sitio
      // por completo (window.location, no navigate) para no dejar ningún estado
      // en memoria apuntando a un usuario borrado.
      // logout() llama a /auth/logout, que puede fallar porque el usuario ya no
      // existe — da igual, la sesión local se limpia y salimos igual.
      await logout().catch(() => undefined)
      window.location.href = '/'
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setDeleteError(message ?? 'No se pudo eliminar la cuenta. Intenta de nuevo.')
      setIsDeletingNow(false)
    }
  }

  function startEditingPhone() {
    setIsEditingPhone(true)
    setPhoneStep('input')
    setPhoneInput('')
    setOtpDigits(['', '', '', '', '', ''])
    setPhoneError(null)
    setDevPhoneCode(null)
  }

  async function requestPhoneCode() {
    setPhoneError(null)
    setIsSendingCode(true)
    try {
      const { data } = await api.post<{ devCode?: string }>('/profile/phone/request-otp', { phone: phoneInput })
      setDevPhoneCode(data.devCode ?? null)
      setPhoneStep('code')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setPhoneError(message ?? 'No se pudo enviar el código. Revisa el número e intenta de nuevo.')
    } finally {
      setIsSendingCode(false)
    }
  }

  async function verifyPhoneCode() {
    setPhoneError(null)
    setIsVerifyingCode(true)
    try {
      await api.post('/profile/phone/verify-otp', { code: otpDigits.join('') })
      await fetchMe()
      setIsEditingPhone(false)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setPhoneError(message ?? 'Código inválido o vencido. Intenta de nuevo.')
    } finally {
      setIsVerifyingCode(false)
    }
  }
  const [permission, setPermission] = useState<PushPermissionState>('default')
  // null mientras se confirma con el backend — el permiso del navegador
  // ("granted") no garantiza que la suscripción se haya guardado del lado del
  // servidor (pudo fallar a medio camino, o venir de otra cuenta en este mismo
  // navegador), así que no se asume nada hasta confirmarlo acá.
  const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null)
  const [isToggling, setIsToggling] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function refreshSubscriptionStatus() {
    setPermission(getPushPermissionState())
    api
      .get<{ subscribed: boolean }>('/push/subscription-status')
      .then((res) => setIsSubscribed(res.data.subscribed))
      .catch(() => setIsSubscribed(false))
  }

  useEffect(() => {
    refreshSubscriptionStatus()
  }, [])

  useEffect(() => {
    api
      .get<{ phoneVerificationEnabled: boolean }>('/settings/public')
      .then((res) => setPhoneVerificationEnabled(res.data.phoneVerificationEnabled))
      .catch(() => setPhoneVerificationEnabled(false))
  }, [])

  async function handleEnablePush() {
    setError(null)
    setIsToggling(true)
    try {
      const ok = await subscribeToPush()
      refreshSubscriptionStatus()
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
      setIsSubscribed(false)
    } finally {
      setIsToggling(false)
    }
  }

  const activated = permission === 'granted' && isSubscribed === true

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
          {isSubscribed === null && (permission === 'granted' || permission === 'default') && (
            <p className="mt-3 text-sm text-gray-400">Comprobando...</p>
          )}
          {activated && (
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
          {permission === 'granted' && isSubscribed === false && (
            <div className="mt-3">
              <p className="text-sm text-amber-600">
                Diste permiso, pero no quedaron activadas del todo — intenta de nuevo.
              </p>
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={isToggling}
                className="mt-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {isToggling ? 'Activando...' : 'Reintentar'}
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
          <h2 className="text-sm font-bold text-gray-800">Número de WhatsApp</h2>
          <p className="mt-1 text-sm text-gray-500">
            Úsalo para recibir avisos importantes por WhatsApp además de por correo.
          </p>

          {!phoneVerificationEnabled && (
            <p className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-500">
              Próximamente. Todavía no podemos enviar el código de verificación por SMS.
            </p>
          )}

          {phoneVerificationEnabled && !isEditingPhone && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-gray-800">
                {user?.phone ? maskPhone(user.phone) : 'Todavía no has agregado un número'}
              </span>
              <button
                type="button"
                onClick={startEditingPhone}
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                {user?.phone ? 'Cambiar' : 'Agregar'}
              </button>
            </div>
          )}

          {phoneVerificationEnabled && isEditingPhone && phoneStep === 'input' && (
            <div className="mt-3 flex flex-col gap-2">
              <input
                type="tel"
                placeholder="+57 300 123 4567"
                value={phoneInput}
                onChange={(event) => setPhoneInput(event.target.value)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={requestPhoneCode}
                  disabled={isSendingCode || !phoneInput.trim()}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isSendingCode ? 'Enviando...' : 'Enviar código'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingPhone(false)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-700"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {phoneVerificationEnabled && isEditingPhone && phoneStep === 'code' && (
            <div className="mt-3 flex flex-col items-start gap-3">
              <p className="text-sm text-gray-500">Enviamos un código de 6 dígitos a {phoneInput}.</p>
              <OtpInputs digits={otpDigits} onChange={setOtpDigits} />
              {devPhoneCode && (
                <p className="text-xs text-gray-400">(Solo desarrollo) Tu código es {devPhoneCode}.</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={verifyPhoneCode}
                  disabled={isVerifyingCode || otpDigits.some((d) => !d)}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isVerifyingCode ? 'Verificando...' : 'Verificar'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingPhone(false)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-700"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {phoneError && <p className="mt-2 text-sm text-red-500">{phoneError}</p>}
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

        {/* Borrado autoservicio (RGPD / Habeas Data). Antes no existía: para
            irse había que escribirle al equipo y esperar. */}
        <section className="mt-4 rounded-xl border border-red-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-red-700">Eliminar mi cuenta</h2>
          <p className="mt-1 text-xs text-gray-500">
            Se borran tu perfil, fotos, matches y conversaciones. Es inmediato y no se puede
            deshacer.
          </p>

          {!isDeleting ? (
            <button
              type="button"
              onClick={() => {
                setIsDeleting(true)
                setDeleteError(null)
                setDeletePassword('')
              }}
              className="mt-3 rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
            >
              Eliminar mi cuenta
            </button>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              <label htmlFor="delete-password" className="text-xs font-medium text-gray-700">
                Confirma tu contraseña para continuar
              </label>
              <input
                id="delete-password"
                type="password"
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
              />
              {deleteError && <p className="text-sm text-red-600">{deleteError}</p>}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void deleteAccount()}
                  disabled={!deletePassword || isDeletingNow}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {isDeletingNow ? 'Eliminando...' : 'Sí, eliminar definitivamente'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsDeleting(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </AppShell>
  )
}
