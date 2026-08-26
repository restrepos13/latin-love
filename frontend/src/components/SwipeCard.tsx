import { useState } from 'react'
import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import { formatLocationLabel } from '../lib/location'
import { tagColorClass, tagEmoji } from '../lib/interestStyles'
import type { Candidate, SwipeAction } from '../types'

const SWIPE_THRESHOLD = 120

interface SwipeCardProps {
  candidate: Candidate
  isTop: boolean
  onSwipe: (action: SwipeAction) => void
}

function ChevronLeftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M12 4l-6 6 6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M8 4l6 6-6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function SwipeCard({ candidate, isTop, onSwipe }: SwipeCardProps) {
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-200, 200], [-15, 15])
  const likeOpacity = useTransform(x, [20, 120], [0, 1])
  const passOpacity = useTransform(x, [-120, -20], [1, 0])
  const [photoIndex, setPhotoIndex] = useState(0)

  const photo = candidate.photos[photoIndex]
  const locationLabel = formatLocationLabel(candidate.country, candidate.city)

  function handleDragEnd(_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (info.offset.x > SWIPE_THRESHOLD) {
      onSwipe('LIKE')
    } else if (info.offset.x < -SWIPE_THRESHOLD) {
      onSwipe('PASS')
    } else {
      animate(x, 0)
    }
  }

  function stopDrag(event: { stopPropagation: () => void }) {
    event.stopPropagation()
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
      {photo ? (
        <img
          src={photo.url}
          alt={candidate.name}
          className="pointer-events-none h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gray-100 text-gray-400">
          Sin foto
        </div>
      )}

      {candidate.photos.length > 1 && (
        <>
          <div className="absolute top-3 right-3 left-3 flex gap-1">
            {candidate.photos.map((photoItem, index) => (
              <span
                key={photoItem.id}
                className={`h-1 flex-1 rounded-full ${index === photoIndex ? 'bg-white' : 'bg-white/40'}`}
              />
            ))}
          </div>

          <button
            type="button"
            onPointerDown={stopDrag}
            onClick={(event) => {
              stopDrag(event)
              setPhotoIndex((current) => (current === 0 ? candidate.photos.length - 1 : current - 1))
            }}
            className="absolute top-1/2 left-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
            aria-label="Foto anterior"
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            onPointerDown={stopDrag}
            onClick={(event) => {
              stopDrag(event)
              setPhotoIndex((current) => (current === candidate.photos.length - 1 ? 0 : current + 1))
            }}
            className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
            aria-label="Foto siguiente"
          >
            <ChevronRightIcon />
          </button>
        </>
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
        <h2 className="truncate text-xl font-bold">{candidate.name}</h2>
        {locationLabel && <p className="text-sm text-white/80">{locationLabel}</p>}
        {candidate.sharedInterests.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {candidate.sharedInterests.map((interest) => (
              <span
                key={interest}
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-white ${tagColorClass(interest)}`}
              >
                <span aria-hidden>{tagEmoji(interest)}</span>
                {interest}
              </span>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-white/70">Toca la foto para ver el perfil completo</p>
      </div>
    </motion.div>
  )
}
