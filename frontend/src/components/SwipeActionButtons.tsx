const SIZES = {
  sm: { pass: 'h-9 w-9 text-base', star: 'h-7 w-7 text-sm', like: 'h-9 w-9 text-base' },
  lg: { pass: 'h-11 w-11 text-lg', star: 'h-9 w-9 text-base', like: 'h-11 w-11 text-lg' },
}

export function SwipeActionButtons({
  size = 'sm',
  className = '',
}: {
  size?: keyof typeof SIZES
  className?: string
}) {
  const s = SIZES[size]
  return (
    <div className={`flex items-center gap-3 ${className}`} aria-hidden="true">
      <div
        className={`flex items-center justify-center rounded-full bg-white text-gray-400 shadow-lg ring-1 ring-black/5 ${s.pass}`}
      >
        ✕
      </div>
      <div
        className={`flex items-center justify-center rounded-full bg-white text-gray-400 shadow-lg ring-1 ring-black/5 ${s.star}`}
      >
        ☆
      </div>
      <div
        className={`flex items-center justify-center rounded-full bg-brand-500 text-white shadow-lg shadow-brand-500/30 ${s.like}`}
      >
        ♥
      </div>
    </div>
  )
}
