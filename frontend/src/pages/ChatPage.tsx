import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { AppShell } from '../components/AppShell'
import { ChatWindow } from '../components/ChatWindow'
import { ReportModal } from '../components/ReportModal'
import { api } from '../lib/api'
import type { Match, Profile } from '../types'

export function ChatPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const navigate = useNavigate()
  const [match, setMatch] = useState<Match | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isReportOpen, setIsReportOpen] = useState(false)
  // Preferencia de "Idioma y traducción". Si la petición falla se queda en
  // false, que es el comportamiento de siempre (original detrás del enlace) —
  // nunca debe impedir abrir el chat.
  const [showOriginalAlways, setShowOriginalAlways] = useState(false)

  async function handleBlock() {
    if (!match) return
    if (!window.confirm(`¿Bloquear a ${match.otherUser.name}? No podrán volver a verse.`)) return
    await api.post('/blocks', { blockedUserId: match.otherUser.id })
    navigate('/matches')
  }

  useEffect(() => {
    api
      .get<Match[]>('/matches')
      .then((res) => setMatch(res.data.find((m) => m.id === matchId) ?? null))
      .finally(() => setIsLoading(false))
  }, [matchId])

  useEffect(() => {
    api
      .get<Profile | null>('/profile/me')
      .then((res) => setShowOriginalAlways(res.data?.showOriginalAlways ?? false))
      .catch(() => setShowOriginalAlways(false))
  }, [])

  if (!matchId) return null

  return (
    <AppShell>
      {/* En móvil `h-screen` (100vh) desbordaba: AppShell ya reserva 4rem
          arriba y 5rem abajo para sus barras fijas, así que el chat se salía
          justo esa cantidad y el campo de escribir quedaba debajo de la barra
          inferior. `dvh` además contempla la barra de direcciones de iOS, que
          `vh` ignora y por eso deja contenido tapado al hacer scroll. */}
      <div className="mx-auto flex h-[calc(100dvh-9rem)] w-full max-w-lg flex-1 flex-col overflow-hidden bg-white shadow-sm lg:h-screen">
        <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-3">
          <Link to="/matches" className="text-gray-400">
            ←
          </Link>
          {match?.otherUser.photoUrl && (
            <img
              src={match.otherUser.photoUrl}
              alt={match.otherUser.name}
              className="h-9 w-9 rounded-full object-cover"
            />
          )}
          <span className="flex flex-1 items-center gap-2 font-semibold text-gray-800">
            {isLoading ? 'Cargando...' : (match?.otherUser.name ?? 'Chat')}
            {match?.status === 'PENDING' && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                Pendiente
              </span>
            )}
          </span>
          {match && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsMenuOpen((open) => !open)}
                className="px-2 text-gray-400 hover:text-gray-600"
                aria-label="Más opciones"
              >
                ⋮
              </button>
              {isMenuOpen && (
                <div className="absolute right-0 z-10 mt-1 w-40 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false)
                      setIsReportOpen(true)
                    }}
                    className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Reportar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false)
                      handleBlock()
                    }}
                    className="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-gray-50"
                  >
                    Bloquear
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {match && (
          <ChatWindow
            matchId={matchId}
            otherUserId={match.otherUser.id}
            showOriginalAlways={showOriginalAlways}
          />
        )}
      </div>

      <AnimatePresence>
        {isReportOpen && match && (
          <ReportModal
            targetUserId={match.otherUser.id}
            targetName={match.otherUser.name}
            onClose={() => setIsReportOpen(false)}
          />
        )}
      </AnimatePresence>
    </AppShell>
  )
}
