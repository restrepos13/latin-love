interface TranslationTeaserCardProps {
  title: string
  description: string
}

export function TranslationTeaserCard({ title, description }: TranslationTeaserCardProps) {
  return (
    <div className="rounded-xl border border-brand-300 bg-white p-5">
      <p className="text-xl">✨</p>
      <p className="mt-2 text-sm font-bold text-gray-900">{title}</p>
      <p className="mt-1 text-sm text-gray-600">{description}</p>
    </div>
  )
}
