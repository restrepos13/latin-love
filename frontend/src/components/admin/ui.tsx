import type { ReactNode } from 'react'

/**
 * Primitivas visuales compartidas por las pantallas del panel interno, para que
 * todas se vean como el mismo producto en vez de como pantallas sueltas.
 *
 * Ninguna de estas piezas debe recibir texto que compare roles o insinúe
 * permisos ausentes: quien no puede hacer algo simplemente no ve el control.
 */

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-200 pb-5">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-gray-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Card({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title?: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-xl border border-gray-200 bg-white ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="font-semibold text-gray-900">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      <div className="px-5 py-4">{children}</div>
    </section>
  )
}

// El tono codifica urgencia, no decora: `alert` solo se usa cuando hay algo
// pendiente que requiere acción humana, para que un vistazo baste.
type StatTone = 'neutral' | 'alert' | 'good'

const STAT_TONES: Record<StatTone, string> = {
  neutral: 'text-gray-900',
  alert: 'text-amber-600',
  good: 'text-emerald-600',
}

export function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: ReactNode
  hint?: string
  tone?: StatTone
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-5 py-4">
      <p className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">{label}</p>
      <p className={`mt-1 text-3xl font-extrabold tabular-nums ${STAT_TONES[tone]}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
    </div>
  )
}

export function EmptyState({ icon, title, hint }: { icon: string; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-1 py-8 text-center">
      <span aria-hidden className="text-2xl">
        {icon}
      </span>
      <p className="font-medium text-gray-700">{title}</p>
      {hint && <p className="max-w-sm text-sm text-gray-500">{hint}</p>}
    </div>
  )
}

export function Badge({ tone, children }: { tone: 'pending' | 'done' | 'muted'; children: ReactNode }) {
  const classes = {
    pending: 'bg-amber-100 text-amber-800',
    done: 'bg-emerald-100 text-emerald-800',
    muted: 'bg-gray-100 text-gray-600',
  }[tone]
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${classes}`}>
      {children}
    </span>
  )
}
