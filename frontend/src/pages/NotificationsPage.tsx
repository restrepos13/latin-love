import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AppShell } from '../components/AppShell'
import { MatchModal } from '../components/MatchModal'
import { api } from '../lib/api'
import { useNotificationsStore } from '../stores/notificationsStore'
import { useToastStore } from '../stores/toastStore'
import { formatSmartTime } from '../lib/time'
import type {
  AppNotification,
  Match,
  MatchedUser,
  NotificationsResponse,
  NotificationType,
  SwipeResult,
} from '../types'

// header/tagline se traducen vía t() con estas keys en vez de guardar el
// texto ya resuelto acá — este objeto vive a nivel de módulo, fuera del
// componente, donde el hook useTranslation no está disponible.
const TYPE_DISPLAY: Record<NotificationType, { icon: string; headerKey: string; taglineKey: string }> = {
  LIKE: { icon: '❤️', headerKey: 'types.like.header', taglineKey: 'types.like.tagline' },
  MATCH: { icon: '💕', headerKey: 'types.match.header', taglineKey: 'types.match.tagline' },
  PENDING_MATCH: { icon: '💕', headerKey: 'types.pendingMatch.header', taglineKey: 'types.pendingMatch.tagline' },
  RECOMMENDATION: {
    icon: '✨',
    headerKey: 'types.recommendation.header',
    taglineKey: 'types.recommendation.tagline',
  },
  MESSAGE: { icon: '💬', headerKey: 'types.message.header', taglineKey: 'types.message.tagline' },
  MESSAGE_REQUEST: {
    icon: '💌',
    headerKey: 'types.messageRequest.header',
    taglineKey: 'types.messageRequest.tagline',
  },
  MISSED_LIKE: { icon: '😳', headerKey: 'types.missedLike.header', taglineKey: 'types.missedLike.tagline' },
}

// El id del otro usuario/candidato viaja implícito en linkPath (que ya
// controla nuestro propio backend) — se extrae de ahí en vez de cambiar el
// schema de Notification solo para esto.
function idFromLinkPath(linkPath: string | null): string | null {
  if (!linkPath) return null
  return linkPath.split('/').pop() ?? null
}

// notification.body viene del backend ya renderizado en el idioma que la
// persona tiene guardado como idioma que habla (Profile.primaryLanguage) —
// útil para push, pero puede no coincidir con el idioma de UI que tiene
// elegido ahora mismo acá. Cuando bodyKey existe (viene de una plantilla con
// nombre/variable, ver notificationTemplates.ts en el backend), se vuelve a
// renderizar client-side con el idioma de UI actual en vez de mostrar ese
// valor tal cual. bodyKey es un path relativo a "types." (ej.
// "missedLike.npcBody") — mismo árbol que ya usa TYPE_DISPLAY arriba.
function resolveBody(notification: AppNotification, t: TFunction): string {
  if (!notification.bodyKey) return notification.body
  const params = notification.bodyParams ?? {}
  // pendingMatch es la única plantilla con un nombre genérico propio para
  // cuando no hay nombre real (ver fallbackName en notificationTemplates.ts)
  // — mismo criterio acá para que el resultado no muestre "{{name}}" literal.
  const resolvedParams =
    !('name' in params) && notification.bodyKey.startsWith('pendingMatch.')
      ? { ...params, name: t('types.pendingMatch.fallbackName') }
      : params
  return t(`types.${notification.bodyKey}`, resolvedParams)
}

export function NotificationsPage() {
  const { t } = useTranslation('notifications')
  const navigate = useNavigate()
  const setUnreadCount = useNotificationsStore((state) => state.setUnreadCount)
  const decrementUnreadCount = useNotificationsStore((state) => state.decrementUnreadCount)
  const pushToast = useToastStore((state) => state.push)
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(1)

  const [activeMatch, setActiveMatch] = useState<Match | null>(null)
  const [pendingLikeIds, setPendingLikeIds] = useState<Set<string>>(new Set())
  const [likedBackIds, setLikedBackIds] = useState<Set<string>>(new Set())

  function requestFailedToast(err: unknown, fallbackKey: string) {
    const message = isAxiosError(err) ? err.response?.data?.message : undefined
    pushToast({ title: message ?? t(fallbackKey) })
  }

  function load(targetPage: number) {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<NotificationsResponse>('/notifications', { params: { page: targetPage } })
      .then((res) => {
        setNotifications((current) => (targetPage === 1 ? res.data.items : [...current, ...res.data.items]))
        setHasMore(res.data.hasMore)
        setPage(targetPage)
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load(1)
  }, [])

  // Entrar a esta pantalla ya cuenta como "las viste" — se marcan todas leídas
  // apenas se monta, no solo cuando alguien hace clic en cada una o en el
  // botón explícito (que se deja igual, por si se necesita para otra cosa).
  useEffect(() => {
    markAllRead()
  }, [])

  async function markAllRead() {
    try {
      await api.post('/notifications/read-all')
      setNotifications((current) => current.map((item) => ({ ...item, read: true })))
      setUnreadCount(0)
    } catch (err) {
      requestFailedToast(err, 'errors.markReadFailed')
    }
  }

  async function markRead(notification: AppNotification) {
    if (notification.read) return
    try {
      await api.post(`/notifications/${notification.id}/read`)
      setNotifications((current) =>
        current.map((item) => (item.id === notification.id ? { ...item, read: true } : item)),
      )
      decrementUnreadCount()
    } catch (err) {
      requestFailedToast(err, 'errors.markReadFailed')
    }
  }

  async function handleViewProfile(notification: AppNotification) {
    await markRead(notification)
    if (notification.type === 'MATCH' || notification.type === 'PENDING_MATCH') {
      const matchId = idFromLinkPath(notification.linkPath)
      if (!matchId) return
      try {
        const { data } = await api.get<{ otherUser: MatchedUser }>(`/matches/${matchId}`)
        navigate(`/discover/${data.otherUser.id}`)
      } catch {
        /* si falla, se queda en la página en vez de navegar a un lugar roto */
      }
      return
    }
    if (notification.linkPath) navigate(notification.linkPath)
  }

  // Solo la usan MATCH/PENDING_MATCH: linkPath para esos tipos apunta directo
  // al chat del match (/matches/:id), a diferencia de "Ver Perfil" que lleva
  // al perfil de la otra persona (ver handleViewProfile).
  async function handleSendMessage(notification: AppNotification) {
    await markRead(notification)
    if (notification.linkPath) navigate(notification.linkPath)
  }

  async function handleReturnLike(notification: AppNotification) {
    await markRead(notification)
    const fromUserId = idFromLinkPath(notification.linkPath)
    if (!fromUserId) return

    setPendingLikeIds((current) => new Set(current).add(notification.id))
    try {
      const { data } = await api.post<SwipeResult>('/swipes', { toUserId: fromUserId, action: 'LIKE' })
      if (data.matched && data.match) setActiveMatch(data.match)
      setLikedBackIds((current) => new Set(current).add(notification.id))
    } catch {
      /* deja el botón activo para reintentar */
    } finally {
      setPendingLikeIds((current) => {
        const next = new Set(current)
        next.delete(notification.id)
        return next
      })
    }
  }

  const hasUnread = notifications.some((item) => !item.read)

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-gray-900">{t('page.title')}</h1>
          {hasUnread && (
            <button
              type="button"
              onClick={markAllRead}
              className="text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              {t('page.markAllRead')}
            </button>
          )}
        </div>

        {isLoading && page === 1 && <p className="mt-4 text-gray-500">{t('page.loading')}</p>}
        {!isLoading && loadError && (
          <div className="mt-4 flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{t('errors.loadFailed')}</span>
            <button type="button" onClick={() => load(1)} className="font-semibold underline">
              {t('errors.retry')}
            </button>
          </div>
        )}
        {!isLoading && !loadError && notifications.length === 0 && (
          <p className="mt-4 text-gray-500">{t('page.empty')}</p>
        )}

        <div className="mt-4 flex flex-col gap-3">
          {notifications.map((notification) => {
            const display = TYPE_DISPLAY[notification.type]
            const isReturningLike = pendingLikeIds.has(notification.id)
            const hasLikedBack = likedBackIds.has(notification.id)

            return (
              <div
                key={notification.id}
                onClick={() => markRead(notification)}
                className={`rounded-xl bg-white p-4 shadow-sm ${notification.read ? '' : 'ring-1 ring-brand-200'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-lg font-extrabold text-gray-900">
                      {!notification.read && <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                      {t(display.headerKey)}
                    </p>
                    <p className="mt-0.5 text-sm text-gray-500">
                      <span aria-hidden>{display.icon}</span> {t(display.taglineKey)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-gray-400">{formatSmartTime(notification.createdAt)}</span>
                </div>

                <p className="mt-2 text-sm text-gray-700">{resolveBody(notification, t)}</p>

                <div className="mt-3 flex gap-2">
                  {notification.type === 'LIKE' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleViewProfile(notification)}
                        className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900"
                      >
                        {t('actions.viewProfile')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReturnLike(notification)}
                        disabled={isReturningLike || hasLikedBack}
                        className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                      >
                        {hasLikedBack
                          ? t('actions.likedBack')
                          : isReturningLike
                            ? t('actions.sending')
                            : t('actions.returnLike')}
                      </button>
                    </>
                  )}

                  {(notification.type === 'MATCH' || notification.type === 'PENDING_MATCH') && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleViewProfile(notification)}
                        className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900"
                      >
                        {t('actions.viewProfile')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendMessage(notification)}
                        className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                      >
                        {t('actions.sendMessage')}
                      </button>
                    </>
                  )}

                  {(notification.type === 'RECOMMENDATION' || notification.type === 'MISSED_LIKE') && (
                    <button
                      type="button"
                      onClick={() => handleViewProfile(notification)}
                      className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900"
                    >
                      {t('actions.viewProfile')}
                    </button>
                  )}

                  {(notification.type === 'MESSAGE' || notification.type === 'MESSAGE_REQUEST') && (
                    <button
                      type="button"
                      onClick={() => handleViewProfile(notification)}
                      className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      {t('actions.reply')}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {hasMore && (
          <button
            type="button"
            onClick={() => load(page + 1)}
            disabled={isLoading}
            className="mt-4 w-full rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200 disabled:opacity-60"
          >
            {isLoading ? t('page.loading') : t('page.seeMore')}
          </button>
        )}
      </main>

      {activeMatch && <MatchModal match={activeMatch} onClose={() => setActiveMatch(null)} />}
    </AppShell>
  )
}
