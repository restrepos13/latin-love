import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { getSocket } from '../lib/socket'
import { useAuthStore } from '../stores/authStore'
import { formatSmartTime } from '../lib/time'
import type { Match } from '../types'

export function MatchesPage() {
  const [matches, setMatches] = useState<Match[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const accessToken = useAuthStore((state) => state.accessToken)

  useEffect(() => {
    api
      .get<Match[]>('/matches')
      .then((res) => setMatches(res.data))
      .finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    const socket = getSocket(accessToken)
    if (!socket) return

    function handlePresence({ userId, isOnline }: { userId: string; isOnline: boolean }) {
      setMatches((current) =>
        current.map((match) =>
          match.otherUser.id === userId ? { ...match, otherUser: { ...match.otherUser, isOnline } } : match,
        ),
      )
    }

    socket.on('presence:update', handlePresence)
    return () => {
      socket.off('presence:update', handlePresence)
    }
  }, [accessToken])

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
        <h1 className="text-2xl font-extrabold text-gray-900">Mensajes</h1>

        {isLoading && <p className="mt-4 text-gray-500">Cargando...</p>}

        {!isLoading && matches.length === 0 && (
          <p className="mt-4 text-gray-500">Todavía no tienes matches. ¡Sigue explorando!</p>
        )}

        <ul className="mt-4 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
          {matches.map((match) => (
            <li key={match.id}>
              <Link
                to={`/matches/${match.id}`}
                className="flex items-center gap-3 px-4 py-3 hover:bg-brand-50"
              >
                <div className="relative shrink-0">
                  {match.otherUser.photoUrl ? (
                    <img
                      src={match.otherUser.photoUrl}
                      alt={match.otherUser.name}
                      className="h-12 w-12 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-200 text-gray-400">
                      ?
                    </div>
                  )}
                  {match.otherUser.isOnline && (
                    <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-gray-800">{match.otherUser.name}</p>
                    {match.status === 'PENDING' && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                        Pendiente
                      </span>
                    )}
                  </div>
                  {match.lastMessage && (
                    <p className="truncate text-sm text-gray-500">{match.lastMessage.body}</p>
                  )}
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  {match.lastMessage && (
                    <span className="text-xs text-gray-400">{formatSmartTime(match.lastMessage.createdAt)}</span>
                  )}
                  {match.unreadCount > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">
                      {match.unreadCount}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </AppShell>
  )
}
