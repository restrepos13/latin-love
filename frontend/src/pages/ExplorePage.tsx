import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { ProfileCard } from '../components/ProfileCard'
import { UpcomingEventCard } from '../components/UpcomingEventCard'
import { EXPLORE_CATEGORY_OPTIONS } from '../lib/exploreCategories'
import { api } from '../lib/api'
import { formatLocationLabel } from '../lib/location'
import { useToastStore } from '../stores/toastStore'
import type { ExploreResponse, Intention } from '../types'

export function ExplorePage() {
  const { t } = useTranslation('explore')
  const [selectedCategory, setSelectedCategory] = useState<Intention>(EXPLORE_CATEGORY_OPTIONS[0].value)
  const [response, setResponse] = useState<ExploreResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const pushToast = useToastStore((state) => state.push)

  function load() {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<ExploreResponse>('/discovery/explore', { params: { intention: selectedCategory, page: 1 } })
      .then((res) => setResponse(res.data))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [selectedCategory])

  async function handleLoadMore() {
    if (!response || !response.hasMore) return
    setIsLoadingMore(true)
    try {
      const nextPage = response.page + 1
      const { data } = await api.get<ExploreResponse>('/discovery/explore', {
        params: { intention: selectedCategory, page: nextPage },
      })
      setResponse((current) => (current ? { ...data, items: [...current.items, ...data.items] } : data))
    } catch {
      pushToast({ title: t('errors.loadMoreFailed') })
    } finally {
      setIsLoadingMore(false)
    }
  }

  const selectedOption = EXPLORE_CATEGORY_OPTIONS.find((option) => option.value === selectedCategory)!

  return (
    <AppShell>
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-[1fr_340px]">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900">{t('title')}</h1>

          <div className="relative mt-6 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-8 py-10 text-white">
            <p className="text-xs font-bold tracking-widest text-brand-200 uppercase">{t('hero.eyebrow')}</p>
            <h2 className="mt-3 max-w-lg text-3xl leading-tight font-extrabold">
              {t('hero.title')} <em className="font-serif italic">{t('hero.titleHighlight')}</em>
            </h2>
            <p className="mt-3 max-w-md text-sm text-white/80">
              {t('hero.subtitle')}
            </p>
          </div>

          <div className="mt-8">
            <p className="text-lg font-bold text-gray-900">{t('categories.heading')}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {EXPLORE_CATEGORY_OPTIONS.map((option) => {
                const isSelected = option.value === selectedCategory
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setSelectedCategory(option.value)}
                    className={`relative rounded-xl border p-4 text-start transition ${
                      isSelected
                        ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-xs text-white">
                        ✓
                      </span>
                    )}
                    <span className="text-2xl" aria-hidden>
                      {option.icon}
                    </span>
                    <p className="mt-2 font-bold text-gray-900">{t(option.titleKey)}</p>
                    <p className="mt-0.5 text-xs text-gray-500">{t(option.descriptionKey)}</p>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-8">
            <p className="text-lg font-bold text-gray-900">
              {t('results.heading', { category: t(selectedOption.titleKey).toLowerCase() })}
            </p>

            {isLoading && <p className="mt-4 text-gray-500">{t('results.loading')}</p>}
            {!isLoading && loadError && (
              <div className="mt-4 flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                <span>{t('errors.loadFailed')}</span>
                <button type="button" onClick={load} className="font-semibold underline">
                  {t('errors.retry')}
                </button>
              </div>
            )}
            {!isLoading && !loadError && response?.items.length === 0 && (
              <p className="mt-4 text-gray-500">{t('results.empty')}</p>
            )}

            {!isLoading && response && response.items.length > 0 && (
              <>
                <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {response.items.map((item) => (
                    <Link key={item.id} to={`/discover/${item.id}`}>
                      <ProfileCard
                        className="aspect-[3/4] w-full"
                        photos={item.photos}
                        name={item.name}
                        locationLabel={formatLocationLabel(item.country, item.city)}
                        tags={item.sharedInterests.slice(0, 2)}
                      />
                    </Link>
                  ))}
                </div>

                {response.hasMore && (
                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={isLoadingMore}
                      className="rounded-lg border border-gray-300 px-6 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                    >
                      {isLoadingMore ? t('results.loadMoreLoading') : t('results.loadMore')}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <UpcomingEventCard />
        </aside>
      </main>
    </AppShell>
  )
}
