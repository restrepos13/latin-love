import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { ReportModal } from '../components/ReportModal'
import { ChevronLeftIcon, ChevronRightIcon, CupidArrowIcon } from '../components/icons'
import { api } from '../lib/api'
import { formatLocationLabel } from '../lib/location'
import { tagColorClass, tagEmoji } from '../lib/interestStyles'
import { INTENTION_OPTIONS } from '../lib/intentions'
import { LANGUAGES } from '../lib/languages'
import { useDiscoveryStore } from '../stores/discoveryStore'
import type { ProfileDetail, SwipeAction } from '../types'

const AFFINITY_LABEL: Record<ProfileDetail['affinity'], string> = {
  LOW: 'Baja',
  MEDIUM: 'Media',
  HIGH: 'Alta',
}

export function ProfileDetailPage() {
  const { userId } = useParams<{ userId: string }>()
  const navigate = useNavigate()
  const candidates = useDiscoveryStore((state) => state.candidates)
  const swipe = useDiscoveryStore((state) => state.swipe)

  const [profile, setProfile] = useState<ProfileDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [photoIndex, setPhotoIndex] = useState(0)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isReportOpen, setIsReportOpen] = useState(false)
  const [isSwiping, setIsSwiping] = useState(false)

  useEffect(() => {
    if (!userId) return
    setIsLoading(true)
    api
      .get<ProfileDetail>(`/discovery/${userId}`)
      .then((res) => setProfile(res.data))
      .catch(() => setProfile(null))
      .finally(() => setIsLoading(false))
  }, [userId])

  async function handleBlock() {
    if (!profile) return
    if (!window.confirm(`¿Bloquear a ${profile.name}? No podrán volver a verse.`)) return
    await api.post('/blocks', { blockedUserId: profile.id })
    navigate('/discover')
  }

  async function handleSwipeAction(action: SwipeAction) {
    const candidate = candidates.find((c) => c.id === userId)
    if (!candidate) {
      navigate('/discover')
      return
    }
    setIsSwiping(true)
    try {
      await swipe(candidate, action)
    } catch {
      /* rollback ya lo maneja el store */
    } finally {
      setIsSwiping(false)
    }
    navigate('/discover')
  }

  if (!userId) return null

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl px-6 py-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('/discover')}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
              aria-label="Volver"
            >
              ←
            </button>
            <h1 className="text-2xl font-extrabold text-gray-900">Detalle de Perfil</h1>
          </div>

          {profile && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsMenuOpen((open) => !open)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
                aria-label="Más opciones"
              >
                ⋯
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

        {isLoading && <p className="mt-8 text-gray-500">Cargando perfil...</p>}
        {!isLoading && !profile && <p className="mt-8 text-gray-500">No se pudo cargar este perfil.</p>}

        {profile && (
          <>
            <div className="relative mt-6 aspect-[4/3] w-full overflow-hidden rounded-2xl bg-gray-100">
              {profile.photos[photoIndex] ? (
                <img
                  src={profile.photos[photoIndex].url}
                  alt={profile.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-gray-400">
                  Sin foto
                </div>
              )}

              {profile.photos.length > 1 && (
                <>
                  <div className="absolute top-3 right-3 left-3 flex gap-1">
                    {profile.photos.map((photo, index) => (
                      <span
                        key={photo.id}
                        className={`h-1 flex-1 rounded-full ${index === photoIndex ? 'bg-white' : 'bg-white/40'}`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setPhotoIndex((current) => (current === 0 ? profile.photos.length - 1 : current - 1))
                    }
                    className="absolute top-1/2 left-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
                    aria-label="Foto anterior"
                  >
                    <ChevronLeftIcon />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPhotoIndex((current) => (current === profile.photos.length - 1 ? 0 : current + 1))
                    }
                    className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
                    aria-label="Foto siguiente"
                  >
                    <ChevronRightIcon />
                  </button>
                </>
              )}

              <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent p-4 text-white">
                <h2 className="text-xl font-bold">{profile.name}</h2>
                {formatLocationLabel(profile.country, profile.city) && (
                  <p className="text-sm text-white/80">{formatLocationLabel(profile.country, profile.city)}</p>
                )}
                {profile.interests.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {profile.interests.map((interest) => (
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
                <p className="mt-2 text-sm font-medium text-white/90">
                  Afinidad {AFFINITY_LABEL[profile.affinity]} ❤️
                </p>
              </div>
            </div>

            {profile.bio && (
              <div className="mt-6">
                <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">Sobre mí</p>
                <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{profile.bio}</p>
              </div>
            )}

            {profile.languages.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">Idiomas</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {profile.languages.map((code) => {
                    const language = LANGUAGES.find((l) => l.code === code)
                    return (
                      <span
                        key={code}
                        className="flex items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
                      >
                        <span aria-hidden>{language?.flag ?? '🌐'}</span>
                        {language?.spanishName ?? code}
                      </span>
                    )
                  })}
                </div>
              </div>
            )}

            {profile.intentions.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">Qué busca</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {profile.intentions.map((value) => {
                    const option = INTENTION_OPTIONS.find((o) => o.value === value)
                    return (
                      <span
                        key={value}
                        className="flex items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
                      >
                        <span aria-hidden>{option?.icon}</span>
                        {option?.title ?? value}
                      </span>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="mt-8 flex justify-center gap-6">
              <button
                type="button"
                disabled={isSwiping}
                onClick={() => handleSwipeAction('PASS')}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-2xl text-brand-500 shadow-lg disabled:opacity-40"
                aria-label="Pass"
              >
                ✕
              </button>
              <button
                type="button"
                disabled={isSwiping}
                onClick={() => handleSwipeAction('LIKE')}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg disabled:opacity-40"
                aria-label="Like"
              >
                <CupidArrowIcon />
              </button>
            </div>
          </>
        )}
      </div>

      {isReportOpen && profile && (
        <ReportModal
          targetUserId={profile.id}
          targetName={profile.name}
          onClose={() => setIsReportOpen(false)}
        />
      )}
    </AppShell>
  )
}
