import { Navbar } from '../components/Navbar'
import { SwipeDeck } from '../components/SwipeDeck'

export function DiscoverPage() {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="flex flex-1 items-center justify-center p-6">
        <SwipeDeck />
      </main>
    </div>
  )
}
