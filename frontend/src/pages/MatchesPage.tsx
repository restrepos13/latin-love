import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import type { Match } from '../types'

export function MatchesPage() {
  const [matches, setMatches] = useState<Match[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    api
      .get<Match[]>('/matches')
      .then((res) => setMatches(res.data))
      .finally(() => setIsLoading(false))
  }, [])

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
        <h1 className="text-2xl font-extrabold text-brand-600">Tus matches</h1>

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
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </AppShell>
  )
}
