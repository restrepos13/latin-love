import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence } from 'framer-motion'
import { useDiscoveryStore } from '../stores/discoveryStore'
import { useAuthStore } from '../stores/authStore'
import { getSocket } from '../lib/socket'
import { SwipeCard } from './SwipeCard'
import { MatchModal } from './MatchModal'
import { CupidArrowIcon } from './icons'
import type { Candidate, Match, SwipeAction } from '../types'

const VISIBLE_CARDS = 3
const REFETCH_THRESHOLD = 2

export function SwipeDeck() {
  const { t } = useTranslation('discover')
  const candidates = useDiscoveryStore((state) => state.candidates)
  const isLoading = useDiscoveryStore((state) => state.isLoading)
  const hasFetchedOnce = useDiscoveryStore((state) => state.hasFetchedOnce)
  const loadError = useDiscoveryStore((state) => state.loadError)
  const fetchNext = useDiscoveryStore((state) => state.fetchNext)
  const swipe = useDiscoveryStore((state) => state.swipe)
  const accessToken = useAuthStore((state) => state.accessToken)
  const [activeMatch, setActiveMatch] = useState<Match | null>(null)
  const [exitingAction, setExitingAction] = useState<SwipeAction | null>(null)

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
    // Se marca antes de que discoveryStore remueva el candidato del arreglo
    // (esa parte de swipe() es síncrona) para que React 18 agrupe ambas
    // actualizaciones en el mismo render — así SwipeCard se desmonta ya con
    // la dirección de salida correcta para su animación exit.
    setExitingAction(action)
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
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-2xl bg-gray-50 px-6 text-center text-gray-500">
            {isLoading ? (
              t('deck.searching')
            ) : loadError ? (
              // Un fallo de red decía "No hay más perfiles por ahora", así que
              // parecía que la app estaba vacía y no había forma de reintentar.
              <>
                <p className="text-gray-700">{t('deck.loadError')}</p>
                <button
                  type="button"
                  onClick={() => void fetchNext()}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  {t('deck.retry')}
                </button>
              </>
            ) : (
              t('deck.empty')
            )}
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
                  exitDirection={index === 0 ? exitingAction : null}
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
            loading="lazy"
            decoding="async"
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
          aria-label={t('deck.passAria')}
        >
          ✕
        </button>
        <button
          type="button"
          disabled={!topCandidate}
          onClick={() => topCandidate && handleSwipe(topCandidate, 'LIKE')}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg disabled:opacity-40"
          aria-label={t('deck.likeAria')}
        >
          <CupidArrowIcon />
        </button>
      </div>

      <AnimatePresence>
        {activeMatch && <MatchModal match={activeMatch} onClose={() => setActiveMatch(null)} />}
      </AnimatePresence>
    </div>
  )
}
