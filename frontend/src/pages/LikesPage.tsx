import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { AppShell } from '../components/AppShell'
import { ProfileCard } from '../components/ProfileCard'
import { CupidArrowIcon } from '../components/icons'
import { MatchModal } from '../components/MatchModal'
import { api } from '../lib/api'
import { formatLocationLabel } from '../lib/location'
import { AFFINITY_LABEL_KEY } from '../lib/affinity'
import { useToastStore } from '../stores/toastStore'
import type { Affinity, LikesResponse, Match, SwipeAction, SwipeResult } from '../types'

type Tab = 'received' | 'sent' | 'archived'

const TAB_ENDPOINT: Record<Tab, string> = {
  received: '/likes/received',
  sent: '/likes/sent',
  archived: '/likes/archived',
}

export function LikesPage() {
  const { t } = useTranslation('likes')
  const [tab, setTab] = useState<Tab>('received')
  const [affinityFilter, setAffinityFilter] = useState<Affinity | ''>('')
  const [response, setResponse] = useState<LikesResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [activeMatch, setActiveMatch] = useState<Match | null>(null)
  const pushToast = useToastStore((state) => state.push)

  function load() {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<LikesResponse>(TAB_ENDPOINT[tab], { params: { page: 1, affinity: affinityFilter || undefined } })
      .then((res) => setResponse(res.data))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [tab, affinityFilter])

  async function handleLoadMore() {
    if (!response || !response.hasMore) return
    setIsLoadingMore(true)
    try {
      const nextPage = response.page + 1
      const { data } = await api.get<LikesResponse>(TAB_ENDPOINT[tab], {
        params: { page: nextPage, affinity: affinityFilter || undefined },
      })
      setResponse((current) => (current ? { ...data, items: [...current.items, ...data.items] } : data))
    } catch {
      pushToast({ title: t('errors.loadMoreFailed') })
    } finally {
      setIsLoadingMore(false)
    }
  }

  async function handleAction(cardId: string, action: SwipeAction) {
    setResponse((current) =>
      current ? { ...current, items: current.items.filter((item) => item.id !== cardId) } : current,
    )
    try {
      const { data } = await api.post<SwipeResult>('/swipes', { toUserId: cardId, action })
      if (data.matched && data.match) setActiveMatch(data.match)
    } catch {
      // la tarjeta ya se quitó de la vista; si falla, reaparecerá en el
      // próximo refresh — pero avisamos, para que no parezca que sí pasó.
      pushToast({ title: t('errors.actionFailed') })
    }
  }

  // "Tus Likes" todavía no tiene captura confirmada — este copy es mi mejor estimación,
  // fácil de ajustar cuando llegue el diseño real de esa pestaña.
  const copy = {
    received: { heading: t('tabs.received.heading'), countSuffix: t('tabs.received.countSuffix') },
    sent: { heading: t('tabs.sent.heading'), countSuffix: t('tabs.sent.countSuffix') },
    archived: { heading: t('tabs.archived.heading'), countSuffix: t('tabs.archived.countSuffix') },
  }[tab]

  return (
    <AppShell>
      <main className="mx-auto max-w-6xl px-6 py-6">
        <h1 className="text-3xl font-extrabold text-gray-900">{t('title')}</h1>

        <div className="mt-4 flex items-center justify-between gap-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('received')}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === 'received' ? 'bg-brand-600 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {t('tabs.received.button')}
            </button>
            <button
              type="button"
              onClick={() => setTab('sent')}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === 'sent' ? 'bg-brand-600 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {t('tabs.sent.button')}
            </button>
            <button
              type="button"
              onClick={() => setTab('archived')}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === 'archived' ? 'bg-brand-600 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {t('tabs.archived.button')}
            </button>
          </div>

          <select
            value={affinityFilter}
            onChange={(event) => setAffinityFilter(event.target.value as Affinity | '')}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 focus:border-brand-500 focus:outline-none"
          >
            <option value="">{t('filterPlaceholder')}</option>
            <option value="HIGH">{t(AFFINITY_LABEL_KEY.HIGH)}</option>
            <option value="MEDIUM">{t(AFFINITY_LABEL_KEY.MEDIUM)}</option>
            <option value="LOW">{t(AFFINITY_LABEL_KEY.LOW)}</option>
          </select>
        </div>

        <p className="mt-6 text-lg font-bold text-gray-900">{copy.heading}</p>
        {response && (
          <p className="text-gray-500">
            {String(response.total).padStart(2, '0')} {copy.countSuffix}
          </p>
        )}

        {isLoading && <p className="mt-6 text-gray-500">{t('loading')}</p>}
        {!isLoading && loadError && (
          <div className="mt-6 flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{t('errors.loadFailed')}</span>
            <button type="button" onClick={load} className="font-semibold underline">
              {t('errors.retry')}
            </button>
          </div>
        )}
        {!isLoading && !loadError && response?.items.length === 0 && (
          <p className="mt-6 text-gray-500">{t('empty')}</p>
        )}

        {!isLoading && response && response.items.length > 0 && (
          <>
            {tab === 'archived' ? (
              <ul className="mt-6 flex flex-col divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
                {response.items.map((item) => {
                  const photo = item.photos.find((p) => p.isPrimary) ?? item.photos[0]
                  const locationLabel = formatLocationLabel(item.country, item.city)
                  return (
                    <li key={item.id}>
                      <Link to={`/discover/${item.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                        <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-gray-100">
                          {photo ? (
                            <img src={photo.url} alt={item.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-gray-400">?</div>
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-gray-900">{item.name}</p>
                          {locationLabel && <p className="truncate text-sm text-gray-500">{locationLabel}</p>}
                        </div>
                        <span className="shrink-0 rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-500">
                          {t('notMatched')}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {response.items.map((item) => (
                  <div key={item.id} className="flex flex-col items-center">
                    <Link to={`/discover/${item.id}`} className="w-full">
                      <ProfileCard
                        className="aspect-[3/4] w-full"
                        photos={item.photos}
                        name={item.name}
                        locationLabel={formatLocationLabel(item.country, item.city)}
                        tags={item.interests}
                        affinity={item.affinity}
                        caption={t('cardCaption')}
                      />
                    </Link>

                    {tab === 'received' && (
                      <div className="mt-3 flex gap-4">
                        <button
                          type="button"
                          onClick={() => handleAction(item.id, 'PASS')}
                          className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-xl text-brand-500 shadow disabled:opacity-40"
                          aria-label={t('actions.pass')}
                        >
                          ✕
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAction(item.id, 'LIKE')}
                          className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-700 text-white shadow disabled:opacity-40"
                          aria-label={t('actions.like')}
                        >
                          <CupidArrowIcon />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {response.hasMore && (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                  className="rounded-lg border border-gray-300 px-6 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                >
                  {isLoadingMore ? t('loading') : t('loadMore')}
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <AnimatePresence>
        {activeMatch && <MatchModal match={activeMatch} onClose={() => setActiveMatch(null)} />}
      </AnimatePresence>
    </AppShell>
  )
}
