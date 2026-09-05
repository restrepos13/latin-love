import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { useTranslation } from 'react-i18next'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import { useToastStore } from '../stores/toastStore'
import type { BlockedUser, SupportThread } from '../types'

/* ─── Iconos ──────────────────────────────────────────────────────────────
   Inline y no emoji: el diseño usa pictogramas de trazo dentro de un cuadro
   redondeado, y los emoji cambian de forma según el sistema operativo. */

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path d="m5 13 4 4L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.7l1-1.7h7.6l1 1.7h1.7A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="12" cy="12.5" r="3.2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

function IdIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="8.5" cy="11" r="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 10h4M14 14h4M5 16c.6-1.5 2-2.2 3.5-2.2S11.4 14.5 12 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10.5 18.5h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path d="M12 3l7 2.8v5.4c0 4.4-3 8.2-7 9.3-4-1.1-7-4.9-7-9.3V5.8z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="m9.2 12 2 2 3.6-3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 11v5.5M12 7.8v.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function GuideIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path d="M12 20s-7.4-4.8-7.4-9.7C4.6 7.6 6.9 5.5 9.5 5.5c1.6 0 2.5 1.4 2.5 1.4s.9-1.4 2.5-1.4c2.6 0 4.9 2.1 4.9 4.8C19.4 15.2 12 20 12 20Z" fill="currentColor" />
    </svg>
  )
}

/* ─── Piezas ─────────────────────────────────────────────────────────────── */

// Un nivel de verificación. `state` decide qué se muestra a la derecha: nada
// cuando ya está hecho (el icono verde ya lo comunica), o la acción.
function LevelTile({
  icon,
  iconClass,
  title,
  subtitle,
  state,
  actionLabel,
  onVerify,
  isBusy,
  onDoneClick,
}: {
  icon: ReactNode
  iconClass: string
  title: string
  subtitle: string
  state: 'done' | 'todo'
  actionLabel?: string
  onVerify?: () => void
  isBusy?: boolean
  // Botón fantasma: se ve como un nivel ya resuelto (sin acción real que
  // tomar), pero sigue siendo clickeable — para el correo, que se verifica
  // una sola vez al crear la cuenta y nunca necesita repetirse.
  onDoneClick?: () => void
}) {
  const { t } = useTranslation('settingsHub')
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-gray-900">{title}</p>
          {/* Sin `truncate`: los subtítulos del diseño no caben en una línea a
              este ancho y se cortaban a media palabra. Envolver es preferible a
              esconder la mitad de la frase. */}
          <p className="text-xs text-gray-500">{subtitle}</p>
        </div>
      </div>
      {state === 'todo' && (
        <button
          type="button"
          onClick={onVerify}
          disabled={isBusy}
          className="shrink-0 text-sm font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
        >
          {isBusy ? t('security.levels.verifying') : (actionLabel ?? t('security.levels.verify'))}
        </button>
      )}
      {state === 'done' && onDoneClick && (
        <button
          type="button"
          onClick={onDoneClick}
          className="shrink-0 text-sm font-semibold text-emerald-600 hover:text-emerald-700"
        >
          {t('security.levels.verified')}
        </button>
      )}
    </div>
  )
}

function ActionCard({
  icon,
  title,
  description,
  action,
  onClick,
}: {
  icon: ReactNode
  title: string
  description: string
  action: string
  onClick: () => void
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-gray-200 bg-white p-5">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800 text-white">
        {icon}
      </span>
      <h3 className="mt-4 font-bold text-gray-900">{title}</h3>
      <p className="mt-1 flex-1 text-sm text-gray-500">{description}</p>
      <button
        type="button"
        onClick={onClick}
        className="mt-4 self-start rounded-lg bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900"
      >
        {action}
      </button>
    </div>
  )
}

// Consejos reales, no un enlace muerto: es contenido que no depende de ninguna
// función pendiente, así que se muestra de verdad.
const SAFETY_TIPS = [
  {
    titleKey: 'security.tips.items.rushing.title',
    bodyKey: 'security.tips.items.rushing.body',
  },
  {
    titleKey: 'security.tips.items.money.title',
    bodyKey: 'security.tips.items.money.body',
  },
  {
    titleKey: 'security.tips.items.data.title',
    bodyKey: 'security.tips.items.data.body',
  },
  {
    titleKey: 'security.tips.items.photos.title',
    bodyKey: 'security.tips.items.photos.body',
  },
  {
    titleKey: 'security.tips.items.firstDate.title',
    bodyKey: 'security.tips.items.firstDate.body',
  },
]

/* ─── Asistencia: chat directo con el equipo ───────────────────────────────
   No hay "contacto de confianza" real detrás todavía — lo que sí existe es
   un canal directo para contar el problema y que el equipo responda. */
function AssistanceChat() {
  const { t } = useTranslation('settingsHub')
  const pushToast = useToastStore((state) => state.push)
  const [thread, setThread] = useState<SupportThread | null>(null)
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)

  function load() {
    // Sondeo silencioso cada 6s (ver abajo) — un fallo transitorio de red no
    // necesita su propio aviso, el próximo ciclo ya reintenta solo. Sin este
    // catch, cada fallo quedaba como una promesa rechazada sin atrapar.
    api
      .get<SupportThread>('/support/thread')
      .then((res) => setThread(res.data))
      .catch(() => {})
  }

  useEffect(() => {
    load()
    // Refresco liviano mientras el panel está abierto — así una respuesta del
    // equipo aparece sin que la persona tenga que cerrar y volver a abrir.
    const interval = setInterval(load, 6000)
    return () => clearInterval(interval)
  }, [])

  async function send() {
    const body = draft.trim()
    if (!body) return
    setIsSending(true)
    try {
      await api.post('/support/thread/messages', { body })
      setDraft('')
      load()
    } catch {
      pushToast({ title: t('security.assistance.sendFailed.title'), body: t('security.assistance.sendFailed.body') })
    } finally {
      setIsSending(false)
    }
  }

  return (
    <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-5">
      <h3 className="font-bold text-gray-900">{t('security.assistance.heading')}</h3>
      <p className="mt-1 text-sm text-gray-500">{t('security.assistance.description')}</p>

      <div className="mt-4 flex max-h-80 flex-col gap-2 overflow-y-auto rounded-lg bg-gray-50 p-3">
        {!thread || thread.messages.length === 0 ? (
          <p className="text-sm text-gray-400">{t('security.assistance.empty')}</p>
        ) : (
          thread.messages.map((message) => (
            <div key={message.id} className={`flex ${message.fromUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                  message.fromUser ? 'bg-brand-600 text-white' : 'bg-white text-gray-800 shadow-sm'
                }`}
              >
                {message.body}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="mt-3 flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void send()
          }}
          placeholder={t('security.assistance.placeholder')}
          className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={isSending || !draft.trim()}
          className="rounded-full bg-amber-500 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
        >
          {t('security.assistance.send')}
        </button>
      </div>
    </section>
  )
}

/* ─── Pantalla ───────────────────────────────────────────────────────────── */

export function SecurityPage() {
  const { t } = useTranslation('settingsHub')
  const user = useAuthStore((state) => state.user)
  const fetchMe = useAuthStore((state) => state.fetchMe)
  const pushToast = useToastStore((state) => state.push)

  const [blocked, setBlocked] = useState<BlockedUser[]>([])
  const [isLoadingBlocked, setIsLoadingBlocked] = useState(true)
  const [blockedLoadError, setBlockedLoadError] = useState(false)
  const [unblockingId, setUnblockingId] = useState<string | null>(null)
  const [showBlocked, setShowBlocked] = useState(false)
  const [showTips, setShowTips] = useState(false)
  const [showAssistance, setShowAssistance] = useState(false)
  const [isUploadingSelfie, setIsUploadingSelfie] = useState(false)
  const [isUploadingId, setIsUploadingId] = useState(false)

  const selfieInputRef = useRef<HTMLInputElement>(null)
  const idInputRef = useRef<HTMLInputElement>(null)

  function loadBlocked() {
    setIsLoadingBlocked(true)
    setBlockedLoadError(false)
    api
      .get<BlockedUser[]>('/blocks')
      .then((res) => setBlocked(res.data))
      .catch(() => setBlockedLoadError(true))
      .finally(() => setIsLoadingBlocked(false))
  }

  useEffect(loadBlocked, [])

  async function unblock(blockedUserId: string) {
    setUnblockingId(blockedUserId)
    try {
      await api.delete(`/blocks/${blockedUserId}`)
      setBlocked((current) => current.filter((item) => item.blockedUserId !== blockedUserId))
      pushToast({ title: t('security.toasts.unblocked.title'), body: t('security.toasts.unblocked.body') })
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: t('security.toasts.unblockFailed.title'), body: message ?? t('security.toasts.unblockFailed.body') })
    } finally {
      setUnblockingId(null)
    }
  }

  function comingSoon(what: string) {
    pushToast({ title: t('security.toasts.comingSoon.title'), body: t('security.toasts.comingSoon.body', { what }) })
  }

  async function handleSelfieSelected(file: File | undefined) {
    if (!file) return
    setIsUploadingSelfie(true)
    try {
      const formData = new FormData()
      formData.append('selfie', file)
      const { data } = await api.post<{ matches: boolean; reason: string }>(
        '/profile/verification/selfie',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      )
      if (data.matches) {
        await fetchMe()
        pushToast({ title: t('security.toasts.selfieVerified'), body: data.reason })
      } else {
        pushToast({ title: t('security.toasts.selfieNotVerified'), body: data.reason })
      }
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: t('security.toasts.verifyFailed.title'), body: message ?? t('security.toasts.verifyFailed.body') })
    } finally {
      setIsUploadingSelfie(false)
      if (selfieInputRef.current) selfieInputRef.current.value = ''
    }
  }

  async function handleIdDocumentSelected(file: File | undefined) {
    if (!file) return
    setIsUploadingId(true)
    try {
      const formData = new FormData()
      formData.append('document', file)
      const { data } = await api.post<{ matches: boolean; reason: string }>(
        '/profile/verification/id-document',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      )
      if (data.matches) {
        await fetchMe()
        pushToast({ title: t('security.toasts.idVerified'), body: data.reason })
      } else {
        pushToast({ title: t('security.toasts.idNotVerified'), body: data.reason })
      }
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: t('security.toasts.verifyFailed.title'), body: message ?? t('security.toasts.verifyFailed.body') })
    } finally {
      setIsUploadingId(false)
      if (idInputRef.current) idInputRef.current.value = ''
    }
  }

  // emailVerified puede faltar en sesiones guardadas antes de que el endpoint lo
  // devolviera; se asume verificado porque iniciar sesión ya lo exige. Nunca
  // hace falta re-verificarlo: ya se confirmó una vez al crear la cuenta.
  const emailDone = true
  const phoneDone = Boolean(user?.phone)
  const selfieDone = Boolean(user?.selfieVerifiedAt)
  const idDone = Boolean(user?.idVerifiedAt)

  const doneCount = [emailDone, phoneDone, selfieDone, idDone].filter(Boolean).length
  const allDone = doneCount === 4

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl p-6">
        <div className="flex items-center gap-3">
          <Link
            to="/advanced-features"
            aria-label={t('security.back')}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            <span className="inline-block rtl:rotate-180">←</span>
          </Link>
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">
            {t('security.title')}
          </h1>
        </div>

        <section className="mt-5 flex flex-col gap-6 rounded-2xl bg-gradient-to-r from-brand-900 to-brand-800 px-7 py-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-widest text-brand-200 uppercase">
              {t('security.hero.eyebrow')}
            </p>
            <h2 className="mt-2 text-3xl font-extrabold text-white">{t('security.hero.title')}</h2>
            <p className="mt-2 text-sm text-white/80">{t('security.hero.description')}</p>
          </div>

          <div className="shrink-0 rounded-xl bg-white/10 p-5 lg:max-w-xs">
            <p className="font-bold text-white">
              {allDone ? t('security.hero.status.verified') : t('security.hero.status.pending')}
            </p>
            <p className="mt-1 text-xs text-white/75">
              {allDone
                ? t('security.hero.status.verifiedDetail')
                : t('security.hero.status.pendingDetail', {
                    remaining:
                      4 - doneCount === 1
                        ? t('security.hero.status.remainingOne')
                        : t('security.hero.status.remainingMany', { count: 4 - doneCount }),
                  })}
            </p>
            {!allDone && !phoneDone && (
              <Link
                to="/settings"
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-brand-800 transition hover:bg-brand-50"
              >
                <HeartIcon />
                {t('security.hero.completeVerification')}
              </Link>
            )}
          </div>
        </section>

        {/* El diseño traía "Tu experiencia de idioma" como encabezado, copiado de
            la pantalla de idiomas. Acá corresponde el nivel de verificación. */}
        <h2 className="mt-8 text-2xl font-extrabold tracking-tight text-gray-900">
          {t('security.levels.heading')}
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <LevelTile
            icon={<CheckIcon />}
            iconClass="bg-emerald-100 text-emerald-600"
            title={t('security.levels.email.title')}
            subtitle={t('security.levels.email.subtitle')}
            state="done"
            onDoneClick={() => pushToast({ title: t('security.toasts.alreadyVerified.title'), body: t('security.toasts.alreadyVerified.body') })}
          />
          <LevelTile
            icon={<PhoneIcon />}
            iconClass={phoneDone ? 'bg-emerald-100 text-emerald-600' : 'bg-brand-600 text-white'}
            title={t('security.levels.phone.title')}
            subtitle={phoneDone ? t('security.levels.phone.subtitleDone') : t('security.levels.phone.subtitleTodo')}
            state={phoneDone ? 'done' : 'todo'}
            onVerify={() => {
              window.location.href = '/settings'
            }}
          />
          <LevelTile
            icon={<CameraIcon />}
            iconClass={selfieDone ? 'bg-emerald-100 text-emerald-600' : 'bg-brand-600 text-white'}
            title={t('security.levels.selfie.title')}
            subtitle={selfieDone ? t('security.levels.selfie.subtitleDone') : t('security.levels.selfie.subtitleTodo')}
            state={selfieDone ? 'done' : 'todo'}
            isBusy={isUploadingSelfie}
            onVerify={() => selfieInputRef.current?.click()}
          />
          <LevelTile
            icon={<IdIcon />}
            iconClass={idDone ? 'bg-emerald-100 text-emerald-600' : 'bg-brand-900 text-white'}
            title={t('security.levels.id.title')}
            subtitle={idDone ? t('security.levels.id.subtitleDone') : t('security.levels.id.subtitleTodo')}
            state={idDone ? 'done' : 'todo'}
            isBusy={isUploadingId}
            onVerify={() => idInputRef.current?.click()}
          />
        </div>

        <input
          ref={selfieInputRef}
          type="file"
          accept="image/jpeg,image/png"
          capture="user"
          className="hidden"
          onChange={(event) => void handleSelfieSelected(event.target.files?.[0])}
        />
        <input
          ref={idInputRef}
          type="file"
          accept="image/jpeg,image/png"
          capture="environment"
          className="hidden"
          onChange={(event) => void handleIdDocumentSelected(event.target.files?.[0])}
        />

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ActionCard
            icon={<ShieldIcon />}
            title={t('security.actions.safeDate.title')}
            description={t('security.actions.safeDate.description')}
            action={t('security.actions.safeDate.action')}
            onClick={() => comingSoon(t('security.actions.safeDate.comingSoonName'))}
          />
          <ActionCard
            icon={<InfoIcon />}
            title={t('security.actions.reportBlock.title')}
            description={t('security.actions.reportBlock.description')}
            action={showBlocked ? t('security.actions.reportBlock.hideList') : t('security.actions.reportBlock.viewBlocked')}
            onClick={() => setShowBlocked((open) => !open)}
          />
          <ActionCard
            icon={<GuideIcon />}
            title={t('security.actions.safetyTips.title')}
            description={t('security.actions.safetyTips.description')}
            action={showTips ? t('security.actions.safetyTips.closeGuide') : t('security.actions.safetyTips.readGuide')}
            onClick={() => setShowTips((open) => !open)}
          />
        </div>

        {showBlocked && (
          <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-5">
            <h3 className="font-bold text-gray-900">{t('security.blocked.heading')}</h3>
            <p className="mt-1 text-sm text-gray-500">{t('security.blocked.description')}</p>
            {isLoadingBlocked ? (
              <p className="mt-3 text-sm text-gray-400">{t('security.blocked.loading')}</p>
            ) : blockedLoadError ? (
              <div className="mt-3 flex items-center justify-between rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                <span>{t('security.blocked.loadFailed')}</span>
                <button type="button" onClick={loadBlocked} className="font-semibold underline">
                  {t('security.blocked.retry')}
                </button>
              </div>
            ) : blocked.length === 0 ? (
              <p className="mt-3 text-sm text-gray-400">{t('security.blocked.empty')}</p>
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
                      {unblockingId === item.blockedUserId ? t('security.blocked.unblocking') : t('security.blocked.unblock')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">
              {t('security.blocked.howToFootnote')}
            </p>
          </section>
        )}

        {showTips && (
          <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-5">
            <h3 className="font-bold text-gray-900">{t('security.tips.heading')}</h3>
            <div className="mt-3 flex flex-col divide-y divide-gray-100">
              {SAFETY_TIPS.map((tip) => (
                <div key={tip.titleKey} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-semibold text-gray-900">{t(tip.titleKey)}</p>
                  <p className="mt-0.5 text-sm text-gray-600">{t(tip.bodyKey)}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {showAssistance && <AssistanceChat />}

        <section className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-amber-50 px-5 py-4">
          <p className="text-sm text-amber-900">
            <span className="font-bold">{t('security.assistanceBanner.question')}</span>{' '}
            <span className="text-amber-800/80">{t('security.assistanceBanner.subtext')}</span>
          </p>
          <button
            type="button"
            onClick={() => setShowAssistance((open) => !open)}
            className="shrink-0 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-600"
          >
            {showAssistance ? t('security.assistanceBanner.close') : t('security.assistanceBanner.request')}
          </button>
        </section>
      </main>
    </AppShell>
  )
}
