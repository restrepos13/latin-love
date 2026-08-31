import { useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { AppShell } from '../components/AppShell'
import { SwipeDeck } from '../components/SwipeDeck'
import { DiscoverAvatarRow } from '../components/DiscoverAvatarRow'
import { WhyYouSeeThisCard } from '../components/WhyYouSeeThisCard'
import { NextInQueueCard } from '../components/NextInQueueCard'
import { TranslationTeaserCard } from '../components/TranslationTeaserCard'
import { AdvancedFiltersModal } from '../components/AdvancedFiltersModal'
import { useDiscoveryStore } from '../stores/discoveryStore'

export function DiscoverPage() {
  const candidates = useDiscoveryStore((state) => state.candidates)
  const reset = useDiscoveryStore((state) => state.reset)
  const fetchNext = useDiscoveryStore((state) => state.fetchNext)
  const topCandidate = candidates[0]
  const [showFilters, setShowFilters] = useState(false)

  function handleFiltersApplied() {
    // Los candidatos ya cargados pudieron quedar armados con las preferencias
    // viejas — se descartan y se vuelve a pedir con las nuevas.
    reset()
    void fetchNext()
  }

  return (
    <AppShell>
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="flex items-center justify-between">
            <h1 className="text-3xl font-extrabold text-gray-900">Descubrir</h1>
            <button
              type="button"
              onClick={() => setShowFilters(true)}
              className="flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:border-gray-400"
            >
              ⚙️ Filtros
            </button>
          </div>

          <p className="mt-6 text-lg font-bold text-gray-900">✨ ¿Quién podría gustarte hoy?</p>
          <p className="text-gray-500">Cupido encontró nuevas personas para ti.</p>

          {candidates.length > 0 && (
            <div className="mt-4">
              <DiscoverAvatarRow candidates={candidates} />
            </div>
          )}

          <div className="mt-6">
            <SwipeDeck />
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          {topCandidate && <WhyYouSeeThisCard candidate={topCandidate} />}
          <NextInQueueCard candidates={candidates.slice(1, 4)} />
          <TranslationTeaserCard
            title="Habla sin preocuparte por el idioma."
            description="Cuando hagan match, nuestra IA traduce la conversación en tiempo real."
          />
        </aside>
      </main>

      <AnimatePresence>
        {showFilters && <AdvancedFiltersModal onClose={() => setShowFilters(false)} onApplied={handleFiltersApplied} />}
      </AnimatePresence>
    </AppShell>
  )
}
