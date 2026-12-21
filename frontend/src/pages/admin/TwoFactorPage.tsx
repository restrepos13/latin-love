import { useEffect, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { AdminShell } from '../../components/admin/AdminShell'
import { Badge, Card, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'
import type {
  TwoFactorBackupCodesResponse,
  TwoFactorSetupResponse,
  TwoFactorStatus,
} from '../../types'

type View = 'loading' | 'idle' | 'setup-scan' | 'setup-reveal' | 'reauth' | 'reveal-regenerated'

function extractError(err: unknown, fallback: string): string {
  const message = isAxiosError(err) ? err.response?.data?.message : undefined
  return typeof message === 'string' ? message : fallback
}

export function TwoFactorPage() {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [view, setView] = useState<View>('loading')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [setupData, setSetupData] = useState<TwoFactorSetupResponse | null>(null)
  const [confirmCode, setConfirmCode] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [revealedCodes, setRevealedCodes] = useState<string[] | null>(null)

  const [reauthAction, setReauthAction] = useState<'disable' | 'regenerate' | null>(null)
  const [reauthPassword, setReauthPassword] = useState('')
  const [reauthCode, setReauthCode] = useState('')

  function loadStatus() {
    setLoadError(false)
    api
      .get<TwoFactorStatus>('/admin/2fa/status')
      .then((res) => {
        setStatus(res.data)
        setView('idle')
      })
      .catch(() => {
        setLoadError(true)
        setView('idle')
      })
  }

  useEffect(loadStatus, [])

  async function startSetup() {
    setError(null)
    setIsSubmitting(true)
    try {
      const { data } = await api.post<TwoFactorSetupResponse>('/admin/2fa/setup')
      setSetupData(data)
      setView('setup-scan')
    } catch (err) {
      setError(extractError(err, 'No se pudo iniciar la activación.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleConfirm(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const { data } = await api.post<TwoFactorBackupCodesResponse>('/admin/2fa/confirm', {
        code: confirmCode.trim(),
      })
      setRevealedCodes(data.backupCodes)
      setView('setup-reveal')
      setConfirmCode('')
    } catch (err) {
      setError(extractError(err, 'Código inválido.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  function finishSetupReveal() {
    setSetupData(null)
    setRevealedCodes(null)
    setNotice('Verificación en dos pasos activada.')
    loadStatus()
  }

  function openReauth(action: 'disable' | 'regenerate') {
    setError(null)
    setReauthAction(action)
    setReauthPassword('')
    setReauthCode('')
    setView('reauth')
  }

  async function handleReauthSubmit(event: FormEvent) {
    event.preventDefault()
    if (!reauthAction) return
    setError(null)
    setIsSubmitting(true)
    try {
      if (reauthAction === 'disable') {
        await api.post('/admin/2fa/disable', { password: reauthPassword, code: reauthCode.trim() })
        setNotice('Verificación en dos pasos desactivada.')
        setView('idle')
        loadStatus()
      } else {
        const { data } = await api.post<TwoFactorBackupCodesResponse>('/admin/2fa/backup-codes/regenerate', {
          password: reauthPassword,
          code: reauthCode.trim(),
        })
        setRevealedCodes(data.backupCodes)
        setView('reveal-regenerated')
      }
    } catch (err) {
      setError(extractError(err, 'No se pudo completar la acción.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  function finishRegenerateReveal() {
    setRevealedCodes(null)
    setReauthAction(null)
    setNotice('Códigos de respaldo regenerados.')
    setView('idle')
    loadStatus()
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-2xl px-5 py-7">
        <PageHeader
          title="Mi seguridad"
          description="Verificación en dos pasos para tu propia cuenta — protege el panel interno con algo más que tu contraseña."
        />

        {loadError && (
          <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
            No se pudo cargar el estado de tu 2FA.{' '}
            <button type="button" onClick={loadStatus} className="font-semibold underline">
              Reintentar
            </button>
          </p>
        )}
        {notice && <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{notice}</p>}
        {error && view !== 'setup-scan' && view !== 'reauth' && (
          <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>
        )}

        {view === 'loading' && <p className="mt-6 text-sm text-gray-500">Cargando...</p>}

        {view === 'idle' && status && (
          <Card className="mt-6" title="Estado">
            <div className="flex items-center justify-between gap-3">
              <div>
                {status.enabled ? (
                  <>
                    <Badge tone="done">Activado</Badge>
                    <p className="mt-2 text-sm text-gray-500">
                      Te quedan {status.backupCodesRemaining} código{status.backupCodesRemaining === 1 ? '' : 's'} de
                      respaldo.
                    </p>
                  </>
                ) : (
                  <Badge tone="pending">No activado</Badge>
                )}
              </div>
              {status.enabled ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openReauth('regenerate')}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Regenerar códigos
                  </button>
                  <button
                    type="button"
                    onClick={() => openReauth('disable')}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    Desactivar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={startSetup}
                  disabled={isSubmitting}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {isSubmitting ? 'Iniciando...' : 'Activar'}
                </button>
              )}
            </div>
          </Card>
        )}

        {view === 'setup-scan' && setupData && (
          <Card className="mt-6" title="Escanea el código">
            <div className="flex flex-col items-center gap-4 text-center">
              <img src={setupData.qrCodeDataUrl} alt="Código QR para configurar 2FA" className="h-48 w-48" />
              <p className="text-sm text-gray-500">
                Escanéalo con Google Authenticator, Authy o cualquier app similar. Si no puedes escanear, ingresa esta
                clave manualmente:
              </p>
              <code className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-mono tracking-wider text-gray-800">
                {setupData.secret}
              </code>

              <form onSubmit={handleConfirm} className="mt-2 flex w-full max-w-xs flex-col gap-3">
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  required
                  placeholder="Código de 6 dígitos"
                  value={confirmCode}
                  onChange={(event) => setConfirmCode(event.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-center text-lg tracking-widest focus:border-brand-500 focus:outline-none"
                />
                {error && <p className="text-sm text-red-600">{error}</p>}
                <button
                  type="submit"
                  disabled={isSubmitting || confirmCode.trim().length !== 6}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {isSubmitting ? 'Confirmando...' : 'Confirmar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSetupData(null)
                    setError(null)
                    setView('idle')
                  }}
                  className="text-xs text-gray-500 hover:text-gray-700"
                >
                  Cancelar
                </button>
              </form>
            </div>
          </Card>
        )}

        {(view === 'setup-reveal' || view === 'reveal-regenerated') && revealedCodes && (
          <Card className="mt-6" title="Guarda tus códigos de respaldo">
            <p className="text-sm text-gray-500">
              Cada uno sirve una sola vez, para entrar si pierdes acceso a tu app de autenticación. Guárdalos en un
              lugar seguro — no se van a volver a mostrar.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-gray-50 p-4 font-mono text-sm text-gray-800">
              {revealedCodes.map((backupCode) => (
                <span key={backupCode}>{backupCode}</span>
              ))}
            </div>
            <button
              type="button"
              onClick={view === 'setup-reveal' ? finishSetupReveal : finishRegenerateReveal}
              className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Ya los guardé
            </button>
          </Card>
        )}

        {view === 'reauth' && (
          <Card className="mt-6" title={reauthAction === 'disable' ? 'Desactivar 2FA' : 'Regenerar códigos de respaldo'}>
            <form onSubmit={handleReauthSubmit} className="flex flex-col gap-3">
              <p className="text-sm text-gray-500">
                Confirma tu contraseña y un código actual (de tu app o uno de respaldo) para continuar.
              </p>
              <input
                type="password"
                required
                placeholder="Contraseña"
                value={reauthPassword}
                onChange={(event) => setReauthPassword(event.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
              />
              <input
                type="text"
                required
                placeholder="Código"
                value={reauthCode}
                onChange={(event) => setReauthCode(event.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
              />
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                    reauthAction === 'disable' ? 'bg-red-600 hover:bg-red-700' : 'bg-brand-600 hover:bg-brand-700'
                  }`}
                >
                  {isSubmitting ? 'Confirmando...' : reauthAction === 'disable' ? 'Desactivar' : 'Regenerar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReauthAction(null)
                    setError(null)
                    setView('idle')
                  }}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </Card>
        )}
      </main>
    </AdminShell>
  )
}
