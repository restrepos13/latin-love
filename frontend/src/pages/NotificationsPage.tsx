import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { formatSmartTime } from '../lib/time'
import type { AppNotification, NotificationsResponse, NotificationType } from '../types'

const TYPE_ICONS: Record<NotificationType, string> = {
  MATCH: '💘',
  MESSAGE: '💬',
  LIKE: '❤️',
  MESSAGE_REQUEST: '✉️',
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(1)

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

  async function handleClick(notification: AppNotification) {
    if (!notification.read) {
      await api.post(`/notifications/${notification.id}/read`)
      setNotifications((current) =>
        current.map((item) => (item.id === notification.id ? { ...item, read: true } : item)),
      )
    }
    if (notification.linkPath) navigate(notification.linkPath)
  }

  const hasUnread = notifications.some((item) => !item.read)

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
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

        <ul className="mt-4 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
          {notifications.map((notification) => (
            <li key={notification.id}>
              <button
                type="button"
                onClick={() => handleClick(notification)}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-brand-50 ${
                  notification.read ? '' : 'bg-brand-50/60'
                }`}
              >
                <span className="text-xl" aria-hidden>
                  {TYPE_ICONS[notification.type]}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className={`truncate text-sm ${notification.read ? 'font-medium text-gray-700' : 'font-bold text-gray-900'}`}>
                      {notification.title}
                    </p>
                    <span className="shrink-0 text-xs text-gray-400">
                      {formatSmartTime(notification.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-sm text-gray-500">{notification.body}</p>
                </div>
                {!notification.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
              </button>
            </li>
          ))}
        </ul>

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
    </AppShell>
  )
}
