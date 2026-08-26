import type { NpcDraft } from '../../../types'

export interface TabProps {
  draft: NpcDraft
  update: <K extends keyof NpcDraft>(key: K, value: NpcDraft[K]) => void
}

export const inputClass =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none'

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-gray-700">{label}</span>
      {hint && <span className="mt-0.5 block text-xs text-gray-400">{hint}</span>}
      <div className="mt-1">{children}</div>
    </label>
  )
}

export function Section({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <section className="mt-6 first:mt-0">
      <h3 className="text-xs font-bold tracking-wide text-brand-600 uppercase">{title}</h3>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
      <div className="mt-3 flex flex-col gap-4">{children}</div>
    </section>
  )
}

const LEVEL_LABELS: Record<number, string> = {
  0: '0 — Nada',
  1: '1 — Poco',
  2: '2 — Algo',
  3: '3 — Normal',
  4: '4 — Bastante',
  5: '5 — Mucho',
}

export function LevelSelect({
  value,
  onChange,
}: {
  value: number
  onChange: (next: number) => void
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className={inputClass}
    >
      {[0, 1, 2, 3, 4, 5].map((level) => (
        <option key={level} value={level}>
          {LEVEL_LABELS[level]}
        </option>
      ))}
    </select>
  )
}
