import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { AppShell } from '../components/AppShell'
import { ReportModal } from '../components/ReportModal'
import { ProfileCard } from '../components/ProfileCard'
import { CupidArrowIcon } from '../components/icons'
import { MatchModal } from '../components/MatchModal'
import { api } from '../lib/api'
import { formatLocationLabel } from '../lib/location'
import { INTENTION_OPTIONS } from '../lib/intentions'
import { LANGUAGES } from '../lib/languages'
import { useDiscoveryStore } from '../stores/discoveryStore'
import type { Match, ProfileDetail, SwipeAction, SwipeResult } from '../types'

export function ProfileDetailPage() {
  const { t } = useTranslation('explore')
  const { userId } = useParams<{ userId: string }>()
  const navigate = useNavigate()
  const candidates = useDiscoveryStore((state) => state.candidates)
  const storeSwipe = useDiscoveryStore((state) => state.swipe)

  const [profile, setProfile] = useState<ProfileDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isReportOpen, setIsReportOpen] = useState(false)
  const [isSwiping, setIsSwiping] = useState(false)
  const [activeMatch, setActiveMatch] = useState<Match | null>(null)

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
    if (!window.confirm(t('profileDetail.blockConfirm', { name: profile.name }))) return
    await api.post('/blocks', { blockedUserId: profile.id })
    navigate('/discover')
  }

  async function handleSwipeAction(action: SwipeAction) {
    if (!userId) return
    setIsSwiping(true)
    try {
      // Si el candidato ya está en la cola de Descubrir (se llegó tocando una tarjeta del
      // mazo), se usa el store para que esa cola quede sincronizada. Si no (por ejemplo,
      // llegando desde Likes), se llama al API directo — el store es específico del mazo
      // de swipe, no una fuente de verdad para cualquier candidato por id.
      const candidateInDeck = candidates.find((c) => c.id === userId)
      const result: SwipeResult = candidateInDeck
        ? await storeSwipe(candidateInDeck, action)
        : (await api.post<SwipeResult>('/swipes', { toUserId: userId, action })).data

      if (result.matched && result.match) {
        setActiveMatch(result.match)
        return
      }
      navigate('/discover')
    } catch {
      navigate('/discover')
    } finally {
      setIsSwiping(false)
    }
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
              aria-label={t('profileDetail.back')}
            >
              <span className="inline-block rtl:rotate-180">←</span>
            </button>
            <h1 className="text-2xl font-extrabold text-gray-900">{t('profileDetail.title')}</h1>
          </div>

          {profile && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsMenuOpen((open) => !open)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
                aria-label={t('profileDetail.moreOptions')}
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
                    className="block w-full px-4 py-2 text-start text-sm text-gray-700 hover:bg-gray-50"
                  >
                    {t('profileDetail.report')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false)
                      handleBlock()
                    }}
                    className="block w-full px-4 py-2 text-start text-sm text-red-600 hover:bg-gray-50"
                  >
                    {t('profileDetail.block')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {isLoading && <p className="mt-8 text-gray-500">{t('profileDetail.loading')}</p>}
        {!isLoading && !profile && <p className="mt-8 text-gray-500">{t('profileDetail.loadError')}</p>}

        {profile && (
          <>
            <ProfileCard
              className="mt-6 aspect-[3/4] w-full"
              photos={profile.photos}
              name={profile.name}
              locationLabel={formatLocationLabel(profile.country, profile.city)}
              tags={profile.interests}
              affinity={profile.affinity}
            />

            {profile.bio && (
              <div className="mt-6">
                <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">{t('profileDetail.about')}</p>
                <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{profile.bio}</p>
              </div>
            )}

            {profile.languages.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">{t('profileDetail.languages')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {profile.languages.map((code) => {
                    const language = LANGUAGES.find((l) => l.code === code)
                    return (
                      <span
                        key={code}
                        className="flex items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
                      >
                        <span aria-hidden>{language?.flag ?? '🌐'}</span>
                        {language ? t(`common:languageNames.${code}`) : code}
                      </span>
                    )
                  })}
                </div>
              </div>
            )}

            {profile.intentions.length > 0 && (
              <div className="mt-6">
                <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">{t('profileDetail.lookingFor')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {profile.intentions.map((value) => {
                    const option = INTENTION_OPTIONS.find((o) => o.value === value)
                    return (
                      <span
                        key={value}
                        className="flex items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
                      >
                        <span aria-hidden>{option?.icon}</span>
                        {option ? t(option.titleKey) : value}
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
                aria-label={t('profileDetail.pass')}
              >
                ✕
              </button>
              <button
                type="button"
                disabled={isSwiping}
                onClick={() => handleSwipeAction('LIKE')}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-700 text-white shadow-lg disabled:opacity-40"
                aria-label={t('profileDetail.like')}
              >
                <CupidArrowIcon />
              </button>
            </div>
          </>
        )}
      </div>

      <AnimatePresence>
        {isReportOpen && profile && (
          <ReportModal
            targetUserId={profile.id}
            targetName={profile.name}
            onClose={() => setIsReportOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeMatch && (
          <MatchModal
            match={activeMatch}
            onClose={() => {
              setActiveMatch(null)
              navigate('/discover')
            }}
          />
        )}
      </AnimatePresence>
    </AppShell>
  )
}
