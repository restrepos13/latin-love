import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PhotoPlaceholder } from './PhotoPlaceholder'
import type { Candidate } from '../types'

const MAX_AVATARS = 6

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

// Fila de avatares sobre el mazo — un vistazo rápido a quién viene después
// sin tener que pasar tarjeta por tarjeta. La primera burbuja no es "tu
// historia" (no existe esa función): es un atajo directo a tu perfil.
export function DiscoverAvatarRow({ candidates }: { candidates: Candidate[] }) {
  const { t } = useTranslation('discover')
  return (
    <div className="flex flex-wrap gap-4">
      <Link to="/profile" className="flex w-16 shrink-0 flex-col items-center gap-1.5">
        <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-gray-300 text-gray-400 hover:border-brand-400 hover:text-brand-500">
          <PlusIcon />
        </span>
        <span className="w-full truncate text-center text-xs text-gray-500">{t('avatarRow.yourProfile')}</span>
      </Link>

      {candidates.slice(0, MAX_AVATARS).map((candidate) => {
        const photo = candidate.photos.find((p) => p.isPrimary) ?? candidate.photos[0]
        return (
          <Link
            key={candidate.id}
            to={`/discover/${candidate.id}`}
            className="flex w-16 shrink-0 flex-col items-center gap-1.5"
          >
            <span className="h-14 w-14 overflow-hidden rounded-full ring-2 ring-brand-100">
              {photo ? (
                <img src={photo.url} alt={candidate.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : (
                <PhotoPlaceholder tone="rose" className="h-full w-full" />
              )}
            </span>
            {/* `w-full` es lo que de verdad hace que `truncate` recorte: sin
                esto, el span (hijo de un flex-col con items-center, que no
                estira a sus hijos) solo mide su propio contenido y un nombre
                largo se derramaba fuera del círculo en vez de cortarse. */}
            <span className="w-full truncate text-center text-xs text-gray-600">{candidate.name}</span>
          </Link>
        )
      })}
    </div>
  )
}
