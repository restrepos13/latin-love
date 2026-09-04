import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { useTranslation } from 'react-i18next'
import { AppShell } from '../components/AppShell'
import { OtpInputs } from '../components/OtpInputs'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import { getPushPermissionState, subscribeToPush, unsubscribeFromPush, type PushPermissionState } from '../lib/push'
import { formatFullDate } from '../lib/time'

function maskPhone(phone: string): string {
  return phone.length > 4 ? `${phone.slice(0, -4).replace(/\d/g, '•')}${phone.slice(-4)}` : phone
}

export function SettingsPage() {
  const { t } = useTranslation('settingsHub')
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
      setDeleteError(message ?? t('settings.deleteAccount.errors.generic'))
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
      setPhoneError(message ?? t('settings.phone.errors.sendFailed'))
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
      setPhoneError(message ?? t('settings.phone.errors.invalidCode'))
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
      if (!ok) setError(t('settings.push.errors.permissionDenied'))
    } catch {
      setError(t('settings.push.errors.generic'))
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
        <h1 className="text-2xl font-extrabold text-gray-900">{t('settings.title')}</h1>

        <section className="mt-6 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-gray-800">{t('settings.push.title')}</h2>
          <p className="mt-1 text-sm text-gray-500">{t('settings.push.description')}</p>

          {permission === 'unsupported' && (
            <p className="mt-3 text-sm text-gray-400">{t('settings.push.unsupported')}</p>
          )}
          {permission === 'denied' && (
            <p className="mt-3 text-sm text-gray-400">{t('settings.push.deniedByBrowser')}</p>
          )}
          {isSubscribed === null && (permission === 'granted' || permission === 'default') && (
            <p className="mt-3 text-sm text-gray-400">{t('settings.push.checking')}</p>
          )}
          {activated && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-green-600">{t('settings.push.activated')}</span>
              <button
                type="button"
                onClick={handleDisablePush}
                disabled={isToggling}
                className="text-sm font-semibold text-gray-500 hover:text-gray-700 disabled:opacity-60"
              >
                {t('settings.push.disable')}
              </button>
            </div>
          )}
          {permission === 'granted' && isSubscribed === false && (
            <div className="mt-3">
              <p className="text-sm text-amber-600">{t('settings.push.partiallyGranted')}</p>
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={isToggling}
                className="mt-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {isToggling ? t('settings.push.activating') : t('settings.push.retry')}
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
              {isToggling ? t('settings.push.activating') : t('settings.push.enable')}
            </button>
          )}
          {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
        </section>

        <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-gray-800">{t('settings.phone.title')}</h2>
          <p className="mt-1 text-sm text-gray-500">{t('settings.phone.description')}</p>

          {!phoneVerificationEnabled && (
            <p className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-500">
              {t('settings.phone.comingSoon')}
            </p>
          )}

          {phoneVerificationEnabled && !isEditingPhone && (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-gray-800">
                {user?.phone ? maskPhone(user.phone) : t('settings.phone.noneAdded')}
              </span>
              <button
                type="button"
                onClick={startEditingPhone}
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                {user?.phone ? t('settings.phone.change') : t('settings.phone.add')}
              </button>
            </div>
          )}

          {phoneVerificationEnabled && isEditingPhone && phoneStep === 'input' && (
            <div className="mt-3 flex flex-col gap-2">
              <input
                type="tel"
                placeholder={t('settings.phone.placeholder')}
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
                  {isSendingCode ? t('settings.phone.sending') : t('settings.phone.sendCode')}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingPhone(false)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-700"
                >
                  {t('settings.phone.cancel')}
                </button>
              </div>
            </div>
          )}

          {phoneVerificationEnabled && isEditingPhone && phoneStep === 'code' && (
            <div className="mt-3 flex flex-col items-start gap-3">
              <p className="text-sm text-gray-500">{t('settings.phone.codeSentTo', { phone: phoneInput })}</p>
              <OtpInputs digits={otpDigits} onChange={setOtpDigits} />
              {devPhoneCode && (
                <p className="text-xs text-gray-400">{t('settings.phone.devCode', { code: devPhoneCode })}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={verifyPhoneCode}
                  disabled={isVerifyingCode || otpDigits.some((d) => !d)}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isVerifyingCode ? t('settings.phone.verifying') : t('settings.phone.verify')}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingPhone(false)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-700"
                >
                  {t('settings.phone.cancel')}
                </button>
              </div>
            </div>
          )}

          {phoneError && <p className="mt-2 text-sm text-red-500">{phoneError}</p>}
        </section>

        <section className="mt-4 rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-gray-800">{t('settings.account.title')}</h2>
          <dl className="mt-3 flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">{t('settings.account.email')}</dt>
              <dd className="font-medium text-gray-800">{user?.email}</dd>
            </div>
            {user?.createdAt && (
              <div className="flex justify-between">
                <dt className="text-gray-500">{t('settings.account.memberSince')}</dt>
                <dd className="font-medium text-gray-800">
                  {formatFullDate(user.createdAt)}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {/* Borrado autoservicio (RGPD / Habeas Data). Antes no existía: para
            irse había que escribirle al equipo y esperar. */}
        <section className="mt-4 rounded-xl border border-red-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-red-700">{t('settings.deleteAccount.title')}</h2>
          <p className="mt-1 text-xs text-gray-500">{t('settings.deleteAccount.description')}</p>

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
              {t('settings.deleteAccount.title')}
            </button>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              <label htmlFor="delete-password" className="text-xs font-medium text-gray-700">
                {t('settings.deleteAccount.confirmPassword')}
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
                  {isDeletingNow ? t('settings.deleteAccount.deleting') : t('settings.deleteAccount.confirm')}
                </button>
                <button
                  type="button"
                  onClick={() => setIsDeleting(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  {t('settings.deleteAccount.cancel')}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </AppShell>
  )
}
