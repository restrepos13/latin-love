import { useTranslation } from 'react-i18next'
import { formatLocationLabel } from '../lib/location'
import { PhotoPlaceholder } from './PhotoPlaceholder'
import type { Candidate } from '../types'

export function NextInQueueCard({ candidates }: { candidates: Candidate[] }) {
  const { t } = useTranslation('discover')
  if (candidates.length === 0) return null

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <p className="text-lg font-bold text-gray-900">{t('nextInQueue.title')}</p>
      <ul className="mt-3 flex flex-col gap-3">
        {candidates.map((candidate) => {
          const photo = candidate.photos.find((p) => p.isPrimary) ?? candidate.photos[0]
          const locationLabel = formatLocationLabel(candidate.country, candidate.city)

          return (
            <li key={candidate.id} className="flex items-center gap-3">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
                {photo ? (
                  <img src={photo.url} alt={candidate.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                ) : (
                  <PhotoPlaceholder tone="rose" className="h-full w-full" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-gray-900">{candidate.name}</p>
                {locationLabel && <p className="truncate text-xs text-gray-500">{locationLabel}</p>}
              </div>
              <span className="shrink-0 text-xs text-gray-500">
                {t('nextInQueue.sharedCount', { count: candidate.sharedInterests.length })}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
