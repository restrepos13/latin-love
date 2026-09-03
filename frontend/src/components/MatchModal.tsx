import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { Match, Profile } from '../types'

interface MatchModalProps {
  match: Match
  onClose: () => void
}

interface HeartParticle {
  id: number
  left: number
  size: number
  delay: number
  duration: number
  rotate: number
}

function useHeartBurst(count: number): HeartParticle[] {
  return useMemo(
    () =>
      Array.from({ length: count }, (_, id) => ({
        id,
        left: Math.random() * 100,
        size: 16 + Math.random() * 22,
        delay: Math.random() * 0.6,
        duration: 2.2 + Math.random() * 1.4,
        rotate: Math.random() * 60 - 30,
      })),
    [count],
  )
}

export function MatchModal({ match, onClose }: MatchModalProps) {
  const { t } = useTranslation('discover')
  const hearts = useHeartBurst(22)
  const [myPhotoUrl, setMyPhotoUrl] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<Profile | null>('/profile/me')
      .then((res) => {
        const primary = res.data?.photos.find((photo) => photo.isPrimary) ?? res.data?.photos[0]
        setMyPhotoUrl(primary?.url ?? null)
      })
      .catch(() => {})
  }, [])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-gradient-to-br from-brand-600/90 via-black/80 to-black/90 p-4"
    >
      {hearts.map((heart) => (
        <motion.span
          key={heart.id}
          aria-hidden
          className="pointer-events-none absolute top-0 select-none"
          style={{ left: `${heart.left}%`, fontSize: heart.size }}
          initial={{ y: -40, opacity: 0, rotate: 0 }}
          animate={{ y: '110vh', opacity: [0, 1, 1, 0], rotate: heart.rotate }}
          transition={{ duration: heart.duration, delay: heart.delay, ease: 'easeIn' }}
        >
          ❤️
        </motion.span>
      ))}

      <motion.div
        initial={{ scale: 0.6, opacity: 0, y: 30 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.8, opacity: 0, y: 15 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        className="relative w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl"
      >
        <motion.h2
          initial={{ scale: 0, rotate: -8 }}
          animate={{ scale: 1, rotate: -4 }}
          transition={{ type: 'spring', stiffness: 300, damping: 12, delay: 0.15 }}
          className="text-4xl font-extrabold tracking-tight text-brand-600"
        >
          {t('matchModal.title')}
        </motion.h2>
        <p className="mt-2 text-gray-600">
          {t('matchModal.mutualLike', { name: match.otherUser.name })}
        </p>

        <div className="relative mt-8 flex items-center justify-center">
          <motion.div
            initial={{ x: -60, opacity: 0, rotate: -10 }}
            animate={{ x: 0, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.25 }}
            className="z-10 h-28 w-28 overflow-hidden rounded-full ring-4 ring-white shadow-lg"
          >
            {myPhotoUrl ? (
              <img src={myPhotoUrl} alt={t('matchModal.you')} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gray-200 text-gray-400">
                {t('matchModal.you')}
              </div>
            )}
          </motion.div>

          <motion.div
            initial={{ scale: 0, rotate: 0 }}
            animate={{ scale: [0, 1.3, 1], rotate: [0, 15, -10, 0] }}
            transition={{ delay: 0.55, duration: 0.6, ease: 'easeOut' }}
            className="absolute z-20 text-4xl drop-shadow"
          >
            💕
          </motion.div>

          <motion.div
            initial={{ x: 60, opacity: 0, rotate: 10 }}
            animate={{ x: 0, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16, delay: 0.25 }}
            className="-ml-6 h-28 w-28 overflow-hidden rounded-full ring-4 ring-white shadow-lg"
          >
            {match.otherUser.photoUrl ? (
              <img
                src={match.otherUser.photoUrl}
                alt={match.otherUser.name}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gray-200 text-gray-400">
                {match.otherUser.name.charAt(0)}
              </div>
            )}
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
          className="mt-8 flex flex-col gap-3"
        >
          <Link
            to={`/matches/${match.id}`}
            onClick={onClose}
            className="rounded-full bg-brand-500 px-6 py-3 font-semibold text-white hover:bg-brand-600"
          >
            {t('matchModal.sendMessage')}
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-6 py-3 font-semibold text-gray-500 hover:bg-gray-100"
          >
            {t('matchModal.keepExploring')}
          </button>
        </motion.div>
      </motion.div>
    </motion.div>
  )
}
