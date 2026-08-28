import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { MatchModal } from '../components/MatchModal'
import { MessageRequestModal } from '../components/MessageRequestModal'
import { api } from '../lib/api'
import { formatSmartTime } from '../lib/time'
import type {
  AppNotification,
  Match,
  MatchedUser,
  NotificationsResponse,
  NotificationType,
  SwipeResult,
} from '../types'

const TYPE_DISPLAY: Record<NotificationType, { icon: string; header: string; tagline: string }> = {
  LIKE: { icon: '❤️', header: 'Nuevo Like', tagline: 'Alguien está interesado en ti' },
  MATCH: { icon: '💕', header: '¡Tienes un Fechazo!', tagline: '¡Es un match!' },
  PENDING_MATCH: { icon: '💕', header: 'Fechazo pendiente', tagline: 'Tu match está esperando' },
  RECOMMENDATION: { icon: '✨', header: 'Nueva recomendación', tagline: 'Tienen mucho en común' },
  MESSAGE: { icon: '💬', header: 'Nuevo mensaje', tagline: 'Te escribieron' },
  MESSAGE_REQUEST: { icon: '💌', header: 'Quiere conocerte', tagline: 'Alguien te escribió primero' },
}

// El id del otro usuario/candidato viaja implícito en linkPath (que ya
// controla nuestro propio backend) — se extrae de ahí en vez de cambiar el
// schema de Notification solo para esto.
function idFromLinkPath(linkPath: string | null): string | null {
  if (!linkPath) return null
  return linkPath.split('/').pop() ?? null
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(1)

  const [activeMatch, setActiveMatch] = useState<Match | null>(null)
  const [messageRequestTarget, setMessageRequestTarget] = useState<{ id: string; name: string } | null>(null)
  const [pendingLikeIds, setPendingLikeIds] = useState<Set<string>>(new Set())
  const [likedBackIds, setLikedBackIds] = useState<Set<string>>(new Set())

  function load(targetPage: number) {
    setIsLoading(true)
    api
      .get<NotificationsResponse>('/notifications', { params: { page: targetPage } })
      .then((res) => {
        setNotifications((current) => (targetPage === 1 ? res.data.items : [...current, ...res.data.items]))
        setHasMore(res.data.hasMore)
        setPage(targetPage)
      })
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load(1)
  }, [])

  async function markAllRead() {
    await api.post('/notifications/read-all')
    setNotifications((current) => current.map((item) => ({ ...item, read: true })))
  }

  async function markRead(notification: AppNotification) {
    if (notification.read) return
    await api.post(`/notifications/${notification.id}/read`)
    setNotifications((current) =>
      current.map((item) => (item.id === notification.id ? { ...item, read: true } : item)),
    )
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

  async function handleSendMessage(notification: AppNotification) {
    await markRead(notification)
    if (notification.type === 'RECOMMENDATION') {
      const candidateId = idFromLinkPath(notification.linkPath)
      if (!candidateId) return
      try {
        const { data } = await api.get<{ name: string }>(`/discovery/${candidateId}`)
        setMessageRequestTarget({ id: candidateId, name: data.name })
      } catch {
        /* sin nombre confiable, mejor no abrir el modal con un placeholder raro */
      }
      return
    }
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
          <h1 className="text-2xl font-extrabold text-gray-900">Notificaciones</h1>
          {hasUnread && (
            <button
              type="button"
              onClick={markAllRead}
              className="text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              Marcar todas como leídas
            </button>
          )}
        </div>

        {isLoading && page === 1 && <p className="mt-4 text-gray-500">Cargando...</p>}
        {!isLoading && notifications.length === 0 && (
          <p className="mt-4 text-gray-500">Todavía no tienes notificaciones.</p>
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
                      {display.header}
                    </p>
                    <p className="mt-0.5 text-sm text-gray-500">
                      <span aria-hidden>{display.icon}</span> {display.tagline}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-gray-400">{formatSmartTime(notification.createdAt)}</span>
                </div>

                <p className="mt-2 text-sm text-gray-700">{notification.body}</p>

                <div className="mt-3 flex gap-2">
                  {notification.type === 'LIKE' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleViewProfile(notification)}
                        className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900"
                      >
                        Ver Perfil
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReturnLike(notification)}
                        disabled={isReturningLike || hasLikedBack}
                        className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                      >
                        {hasLikedBack ? 'Like devuelto ✓' : isReturningLike ? 'Enviando...' : 'Devolver Like'}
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
                        Ver Perfil
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendMessage(notification)}
                        className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                      >
                        Enviar Mensaje
                      </button>
                    </>
                  )}

                  {notification.type === 'RECOMMENDATION' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleViewProfile(notification)}
                        className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900"
                      >
                        Ver Perfil
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendMessage(notification)}
                        className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                      >
                        Enviar Mensaje
                      </button>
                    </>
                  )}

                  {(notification.type === 'MESSAGE' || notification.type === 'MESSAGE_REQUEST') && (
                    <button
                      type="button"
                      onClick={() => handleViewProfile(notification)}
                      className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      Responder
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
            {isLoading ? 'Cargando...' : 'Ver más'}
          </button>
        )}
      </main>

      {activeMatch && <MatchModal match={activeMatch} onClose={() => setActiveMatch(null)} />}
      {messageRequestTarget && (
        <MessageRequestModal
          targetUserId={messageRequestTarget.id}
          targetName={messageRequestTarget.name}
          onClose={() => setMessageRequestTarget(null)}
        />
      )}
    </AppShell>
  )
}
