type Tone = 'brand' | 'rose' | 'slate' | 'sand' | 'sunset' | 'night'

const TONE_CLASSES: Record<Tone, string> = {
  brand: 'from-brand-300 to-brand-600',
  rose: 'from-rose-200 to-brand-500',
  slate: 'from-slate-300 to-slate-500',
  sand: 'from-amber-200 to-amber-500',
  sunset: 'from-orange-300 to-brand-600',
  night: 'from-indigo-400 to-slate-800',
}

/** Placeholder for a real photo — swap the parent's <img> in once assets exist. */
export function PhotoPlaceholder({
  tone = 'brand',
  className = '',
}: {
  tone?: Tone
  className?: string
}) {
  return (
    <div className={`bg-gradient-to-b ${TONE_CLASSES[tone]} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 100 100" className="h-full w-full p-5 text-white/90">
        <circle cx="50" cy="36" r="18" fill="currentColor" opacity="0.4" />
        <path d="M18 96c2-22 15-34 32-34s30 12 32 34z" fill="currentColor" opacity="0.4" />
      </svg>
    </div>
  )
}
