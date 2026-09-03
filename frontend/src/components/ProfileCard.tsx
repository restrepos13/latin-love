import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'
import { tagColorClass, tagEmoji } from '../lib/interestStyles'
import { AFFINITY_LABEL_KEY } from '../lib/affinity'
import type { Affinity, Photo } from '../types'

interface ProfileCardProps {
  photos: Photo[]
  name: string
  locationLabel: string
  tags: string[]
  affinity?: Affinity
  caption?: string
  className?: string
}

export function ProfileCard({
  photos,
  name,
  locationLabel,
  tags,
  affinity,
  caption,
  className = '',
}: ProfileCardProps) {
  const { t } = useTranslation('explore')
  const [photoIndex, setPhotoIndex] = useState(0)
  const photo = photos[photoIndex]

  return (
    <div className={`relative overflow-hidden rounded-2xl bg-gray-100 ${className}`}>
      {photo ? (
        <img src={photo.url} alt={name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-gray-400">{t('profileCard.noPhoto')}</div>
      )}

      {photos.length > 1 && (
        <>
          <div className="absolute top-3 right-3 left-3 flex gap-1">
            {photos.map((photoItem, index) => (
              <span
                key={photoItem.id}
                className={`h-1 flex-1 rounded-full ${index === photoIndex ? 'bg-white' : 'bg-white/40'}`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPhotoIndex((current) => (current === 0 ? photos.length - 1 : current - 1))}
            className="absolute top-1/2 left-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
            aria-label={t('profileCard.previousPhoto')}
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            onClick={() => setPhotoIndex((current) => (current === photos.length - 1 ? 0 : current + 1))}
            className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
            aria-label={t('profileCard.nextPhoto')}
          >
            <ChevronRightIcon />
          </button>
        </>
      )}

      <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent p-4 text-white">
        <h2 className="truncate text-xl font-bold">{name}</h2>
        {locationLabel && <p className="text-sm text-white/80">{locationLabel}</p>}
        {tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-white ${tagColorClass(tag)}`}
              >
                <span aria-hidden>{tagEmoji(tag)}</span>
                {tag}
              </span>
            ))}
          </div>
        )}
        {affinity && (
          <p className="mt-2 text-sm font-medium text-white/90">
            {t('profileCard.affinity', { label: t(AFFINITY_LABEL_KEY[affinity]) })}
          </p>
        )}
        {caption && <p className="mt-2 text-xs text-white/70">{caption}</p>}
      </div>
    </div>
  )
}
