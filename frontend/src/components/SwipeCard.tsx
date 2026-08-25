import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import type { Candidate, SwipeAction } from '../types'

const SWIPE_THRESHOLD = 120

interface SwipeCardProps {
  candidate: Candidate
  isTop: boolean
  onSwipe: (action: SwipeAction) => void
}

export function SwipeCard({ candidate, isTop, onSwipe }: SwipeCardProps) {
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-200, 200], [-15, 15])
  const likeOpacity = useTransform(x, [20, 120], [0, 1])
  const passOpacity = useTransform(x, [-120, -20], [1, 0])

  const primaryPhoto = candidate.photos.find((photo) => photo.isPrimary) ?? candidate.photos[0]

  function handleDragEnd(_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (info.offset.x > SWIPE_THRESHOLD) {
      onSwipe('LIKE')
    } else if (info.offset.x < -SWIPE_THRESHOLD) {
      onSwipe('PASS')
    } else {
      animate(x, 0)
    }
  }

  return (
    <motion.div
      className="absolute inset-0 select-none overflow-hidden rounded-2xl bg-white shadow-xl"
      style={{ x, rotate }}
      drag={isTop ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={1}
      onDragEnd={handleDragEnd}
      whileTap={{ cursor: 'grabbing' }}
    >
      {primaryPhoto ? (
        <img
          src={primaryPhoto.url}
          alt={candidate.name}
          className="pointer-events-none h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gray-100 text-gray-400">
          Sin foto
        </div>
      )}

      <motion.div
        className="absolute top-6 left-6 -rotate-12 rounded-lg border-4 border-green-500 px-3 py-1 text-2xl font-extrabold text-green-500"
        style={{ opacity: likeOpacity }}
      >
        LIKE
      </motion.div>
      <motion.div
        className="absolute top-6 right-6 rotate-12 rounded-lg border-4 border-red-500 px-3 py-1 text-2xl font-extrabold text-red-500"
        style={{ opacity: passOpacity }}
      >
        NOPE
      </motion.div>

      <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent p-4 text-white">
        <h2 className="truncate text-xl font-bold">
          {candidate.name}, {candidate.age}
        </h2>
        {candidate.distanceKm !== undefined && (
          <p className="text-sm text-white/80">{candidate.distanceKm} km de distancia</p>
        )}
        <p className="mt-1 line-clamp-2 text-sm text-white/90">{candidate.bio}</p>
        {candidate.sharedInterests.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {candidate.sharedInterests.map((interest) => (
              <span
                key={interest}
                className="rounded-full bg-white/20 px-2 py-0.5 text-xs text-white"
              >
                {interest}
              </span>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
}
