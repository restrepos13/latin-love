import { useEffect, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { useDiscoveryStore } from '../stores/discoveryStore'
import { useAuthStore } from '../stores/authStore'
import { getSocket } from '../lib/socket'
import { SwipeCard } from './SwipeCard'
import { MatchModal } from './MatchModal'
import type { Candidate, Match, SwipeAction } from '../types'

const VISIBLE_CARDS = 3
const REFETCH_THRESHOLD = 2

// Aproximación simple del ícono de Cupido de la marca (corazón + flecha) — dibujar un
// querubín detallado a mano en SVG no es confiable, esto es reconocible y mantenible.
function CupidArrowIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 16.5C10 16.5 2.5 11.5 2.5 6.8C2.5 4.2 4.5 2.5 6.8 2.5C8.6 2.5 10 4 10 4C10 4 11.4 2.5 13.2 2.5C15.5 2.5 17.5 4.2 17.5 6.8C17.5 11.5 10 16.5 10 16.5Z"
        fill="currentColor"
      />
      <path d="M1.5 18.5L16 4" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
      <path
        d="M16 4L12.5 4.5M16 4L15.5 7.5"
        stroke="white"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M1.5 18.5L4 17.8M1.5 18.5L2.2 16"
        stroke="white"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function SwipeDeck() {
  const candidates = useDiscoveryStore((state) => state.candidates)
  const isLoading = useDiscoveryStore((state) => state.isLoading)
  const hasFetchedOnce = useDiscoveryStore((state) => state.hasFetchedOnce)
  const fetchNext = useDiscoveryStore((state) => state.fetchNext)
  const swipe = useDiscoveryStore((state) => state.swipe)
  const accessToken = useAuthStore((state) => state.accessToken)
  const [activeMatch, setActiveMatch] = useState<Match | null>(null)

  useEffect(() => {
    fetchNext()
  }, [fetchNext])

  useEffect(() => {
    if (hasFetchedOnce && !isLoading && candidates.length <= REFETCH_THRESHOLD) {
      fetchNext()
    }
  }, [candidates.length, hasFetchedOnce, isLoading, fetchNext])

  useEffect(() => {
    const socket = getSocket(accessToken)
    if (!socket) return

    function handleNewMatch(payload: { match: Match }) {
      setActiveMatch(payload.match)
    }

    socket.on('match:new', handleNewMatch)
    return () => {
      socket.off('match:new', handleNewMatch)
    }
  }, [accessToken])

  async function handleSwipe(candidate: Candidate, action: SwipeAction) {
    try {
      const result = await swipe(candidate, action)
      if (result.matched && result.match) {
        setActiveMatch(result.match)
      }
    } catch {
      /* rollback is handled inside the store */
    }
  }

  const topCandidate = candidates[0]
  const nextCandidate = candidates[1]
  const nextPhotoUrl = nextCandidate
    ? (nextCandidate.photos.find((photo) => photo.isPrimary) ?? nextCandidate.photos[0])?.url
    : undefined

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative h-[65vh] max-h-[600px] w-full max-w-sm">
        {candidates.length === 0 ? (
          <div className="flex h-full w-full items-center justify-center rounded-2xl bg-gray-50 text-center text-gray-500">
            {isLoading ? 'Buscando personas...' : 'No hay más perfiles por ahora'}
          </div>
        ) : (
          <AnimatePresence>
            {candidates
              .slice(0, VISIBLE_CARDS)
              .map((candidate, index) => (
                <SwipeCard
                  key={candidate.id}
                  candidate={candidate}
                  isTop={index === 0}
                  onSwipe={(action) => handleSwipe(candidate, action)}
                />
              ))
              .reverse()}
          </AnimatePresence>
        )}

        {nextPhotoUrl && (
          <img
            src={nextPhotoUrl}
            alt=""
            aria-hidden="true"
            className="absolute -bottom-4 -right-2 h-14 w-14 rounded-full object-cover ring-4 ring-white shadow-lg"
          />
        )}
      </div>

      <div className="flex gap-6">
        <button
          type="button"
          disabled={!topCandidate}
          onClick={() => topCandidate && handleSwipe(topCandidate, 'PASS')}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-2xl text-brand-500 shadow-lg disabled:opacity-40"
          aria-label="Pass"
        >
          ✕
        </button>
        <button
          type="button"
          disabled={!topCandidate}
          onClick={() => topCandidate && handleSwipe(topCandidate, 'LIKE')}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg disabled:opacity-40"
          aria-label="Like"
        >
          <CupidArrowIcon />
        </button>
      </div>

      {activeMatch && <MatchModal match={activeMatch} onClose={() => setActiveMatch(null)} />}
    </div>
  )
}
