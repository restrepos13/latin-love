import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { api } from '../lib/api'
import { AgeRangeSlider } from './AgeRangeSlider'
import { INTENTION_OPTIONS } from '../lib/intentions'
import type { Gender, Intention, Profile } from '../types'

interface AdvancedFiltersModalProps {
  onClose: () => void
  onApplied: () => void
}

function GenderPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-full border px-4 py-2.5 text-sm font-semibold transition ${
        active ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-300 text-gray-800 hover:border-gray-400'
      }`}
    >
      {label}
    </button>
  )
}

// "Ambos" y "Todos" son deliberadamente distintos: Ambos es solo mujeres+hombres
// (el caso más común), Todos es el espectro completo de Gender, TRANS y OTHER
// incluidos — antes "Todos" en realidad excluía OTHER por un descuido, dejando
// a esos perfiles fuera del feed de cualquiera que lo hubiera elegido.
const ALL_GENDERS: Gender[] = ['MALE', 'FEMALE', 'TRANS', 'OTHER']
const GENDER_PRESETS: { label: string; genders: Gender[] }[] = [
  { label: 'Mujeres', genders: ['FEMALE'] },
  { label: 'Hombres', genders: ['MALE'] },
  { label: 'Ambos', genders: ['MALE', 'FEMALE'] },
  { label: 'Todos', genders: ALL_GENDERS },
]

export function AdvancedFiltersModal({ onClose, onApplied }: AdvancedFiltersModalProps) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [minAge, setMinAge] = useState(18)
  const [maxAge, setMaxAge] = useState(50)
  const [preferredGenders, setPreferredGenders] = useState<Gender[]>([])
  const [intention, setIntention] = useState<Intention | ''>('')
  const [requireVerifiedMatches, setRequireVerifiedMatches] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<Profile>('/profile/me')
      .then((res) => {
        const p = res.data
        setProfile(p)
        setMinAge(p.minAge)
        setMaxAge(p.maxAge)
        setPreferredGenders(p.preferredGenders)
        setIntention(p.intentions[0] ?? '')
        setRequireVerifiedMatches(p.requireVerifiedMatches)
      })
      .catch(() => setError('No se pudo cargar tus preferencias actuales.'))
      .finally(() => setIsLoading(false))
  }, [])

  function handleAgeChange(nextMin: number, nextMax: number) {
    setMinAge(nextMin)
    setMaxAge(nextMax)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!profile) return
    setIsSaving(true)
    setError(null)
    try {
      // GET /profile/me devuelve los campos opcionales sin definir como
      // `null` (así los guarda Prisma) — el schema del backend los espera
      // como `undefined`, no `null`, o rechaza la petición entera con 400.
      // Todo lo demás sí se manda tal cual, ya viene bien formado.
      await api.put('/profile/me', {
        ...profile,
        bio: profile.bio ?? undefined,
        country: profile.country ?? undefined,
        city: profile.city ?? undefined,
        lat: profile.lat ?? undefined,
        lng: profile.lng ?? undefined,
        primaryLanguage: profile.primaryLanguage ?? undefined,
        minAge,
        maxAge,
        preferredGenders,
        intentions: intention ? [intention] : [],
        requireVerifiedMatches,
      })
      onApplied()
      onClose()
    } catch {
      setError('No se pudieron guardar los filtros. Intenta de nuevo.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-bold tracking-wide text-brand-600 uppercase">Filtros avanzados</p>
            <h2 className="mt-1 text-2xl font-extrabold text-gray-900">Tu conexión ideal</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="text-gray-400 hover:text-gray-600">
            ✕
          </button>
        </div>

        {isLoading && <p className="mt-6 text-sm text-gray-400">Cargando...</p>}

        {!isLoading && profile && (
          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-6">
            <div>
              <p className="text-sm font-bold text-gray-800">Rango de edad</p>
              <div className="mt-2">
                <AgeRangeSlider min={18} max={99} valueMin={minAge} valueMax={maxAge} onChange={handleAgeChange} />
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-gray-800">Sexo</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {GENDER_PRESETS.map((preset) => (
                  <GenderPill
                    key={preset.label}
                    label={preset.label}
                    active={
                      preferredGenders.length === preset.genders.length &&
                      preset.genders.every((g) => preferredGenders.includes(g))
                    }
                    onClick={() => setPreferredGenders(preset.genders)}
                  />
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-gray-800">Busco</p>
              <select
                value={intention}
                onChange={(event) => setIntention(event.target.value as Intention | '')}
                className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
              >
                <option value="">Selecciona una opción</option>
                {INTENTION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.title}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={requireVerifiedMatches}
                onChange={(event) => setRequireVerifiedMatches(event.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
              />
              Mostrar solo perfiles verificados
            </label>

            {error && <p className="text-sm text-red-500">{error}</p>}

            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSaving ? 'Guardando...' : 'Ver perfiles compatibles'}
            </button>
          </form>
        )}
      </motion.div>
    </motion.div>
  )
}
