import { AppShell } from '../components/AppShell'
import { SwipeDeck } from '../components/SwipeDeck'
import { WhyYouSeeThisCard } from '../components/WhyYouSeeThisCard'
import { NextInQueueCard } from '../components/NextInQueueCard'
import { TranslationTeaserCard } from '../components/TranslationTeaserCard'
import { useDiscoveryStore } from '../stores/discoveryStore'

export function DiscoverPage() {
  const candidates = useDiscoveryStore((state) => state.candidates)
  const topCandidate = candidates[0]

  return (
    <AppShell>
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 lg:grid-cols-[1fr_340px]">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900">Descubrir</h1>

          <p className="mt-6 text-lg font-bold text-gray-900">✨ Recomendaciones para ti</p>
          <p className="text-gray-500">Personas seleccionadas según tus intereses y preferencias.</p>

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
    </AppShell>
  )
}
