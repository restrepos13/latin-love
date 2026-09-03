import { useTranslation } from 'react-i18next'

interface AgeRangeSliderProps {
  min: number
  max: number
  valueMin: number
  valueMax: number
  onChange: (min: number, max: number) => void
}

// Dos <input type="range"> nativos superpuestos (ver .range-thumb-only en
// index.css) en vez de una librería — es el único par de valores tipo
// "rango" en toda la app, no justifica una dependencia nueva.
export function AgeRangeSlider({ min, max, valueMin, valueMax, onChange }: AgeRangeSliderProps) {
  const { t } = useTranslation('discover')
  const span = max - min || 1
  const minPercent = ((valueMin - min) / span) * 100
  const maxPercent = ((valueMax - min) / span) * 100

  return (
    <div>
      <p className="text-sm font-bold text-gray-900">
        {valueMin} – {valueMax}
      </p>
      <div className="relative mt-3 h-5 w-full">
        <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-gray-200" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-brand-600"
          style={{ left: `${minPercent}%`, width: `${maxPercent - minPercent}%` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          value={valueMin}
          onChange={(event) => onChange(Math.min(Number(event.target.value), valueMax - 1), valueMax)}
          className="range-thumb-only pointer-events-none absolute top-1/2 h-1.5 w-full -translate-y-1/2 bg-transparent"
          aria-label={t('ageSlider.minAge')}
        />
        <input
          type="range"
          min={min}
          max={max}
          value={valueMax}
          onChange={(event) => onChange(valueMin, Math.max(Number(event.target.value), valueMin + 1))}
          className="range-thumb-only pointer-events-none absolute top-1/2 h-1.5 w-full -translate-y-1/2 bg-transparent"
          aria-label={t('ageSlider.maxAge')}
        />
      </div>
    </div>
  )
}
