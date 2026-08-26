import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { InterestPicker } from '../components/InterestPicker'
import { BrandMark } from '../components/BrandMark'
import { BackButton } from '../components/BackButton'
import { searchCountries, type Country } from '../lib/countries'
import { LANGUAGES } from '../lib/languages'
import type { Gender, Intention, Interest, Photo, ProfileUpdateInput } from '../types'

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

// Debe coincidir con los límites que valida backend/src/modules/profile/storage.ts
const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png']
const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M14 14l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function ChevronLeftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M12 4l-6 6 6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M8 4l6 6-6 6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function countryCodeToFlagEmoji(code: string): string {
  return code
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
}

interface BigDataCloudResult {
  countryName?: string
  countryCode?: string
  city?: string
}

function PillButton({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-6 py-2.5 text-sm font-medium transition ${
        active
          ? 'border-brand-600 bg-brand-600 text-white'
          : 'border-gray-300 text-gray-800 hover:border-gray-400'
      }`}
    >
      {label}
    </button>
  )
}

const INTENTION_OPTIONS: {
  value: Intention
  icon: string
  title: string
  description: string
}[] = [
  {
    value: 'RELATIONSHIP',
    icon: '💕',
    title: 'Una relación',
    description: 'Algo que pueda convertirse en algo especial.',
  },
  {
    value: 'CASUAL',
    icon: '💬',
    title: 'Conocer a alguien especial',
    description: 'Empezar con una buena conversación y ver qué pasa.',
  },
  {
    value: 'INTERCULTURAL',
    icon: '🌍',
    title: 'Una conexión intercultural',
    description: 'Conocer a alguien de otra cultura y compartir experiencias.',
  },
  {
    value: 'NEW_EXPERIENCES',
    icon: '✨',
    title: 'Nuevas experiencias',
    description: 'Descubrir personas, lugares e historias diferentes.',
  },
]

function IntentionCard({
  icon,
  title,
  description,
  active,
  onClick,
}: {
  icon: string
  title: string
  description: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col rounded-xl border p-4 text-left transition ${
        active ? 'border-brand-600' : 'border-gray-300 hover:border-gray-400'
      }`}
    >
      <div className="flex items-start justify-between">
        <span className="text-xl">{icon}</span>
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
            active ? 'border-brand-600 bg-brand-600' : 'border-gray-300'
          }`}
        >
          {active && <span className="h-2 w-2 rounded-full bg-white" />}
        </span>
      </div>
      <p className="mt-2 text-sm font-bold text-gray-900">{title}</p>
      <p className="mt-1 text-xs text-gray-500">{description}</p>
    </button>
  )
}

function ProfilePreviewCard({
  photos,
  name,
  locationLabel,
  languagesLabel,
  tags,
  bio,
}: {
  photos: Photo[]
  name: string
  locationLabel: string
  languagesLabel: string
  tags: string[]
  bio: string
}) {
  const [photoIndex, setPhotoIndex] = useState(0)
  const photo = photos[photoIndex]

  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-gray-100">
      {photo ? (
        <img src={photo.url} alt={name} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-gray-400">Sin foto</div>
      )}

      {photos.length > 1 && (
        <>
          <div className="absolute top-3 right-3 left-3 flex gap-1">
            {photos.map((photoItem, index) => (
              <span
                key={photoItem.id}
                className={`h-1 flex-1 rounded-full ${index === photoIndex ? 'bg-white' : 'bg-white/40'}`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPhotoIndex((current) => (current === 0 ? photos.length - 1 : current - 1))}
            className="absolute top-1/2 left-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
          >
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            onClick={() => setPhotoIndex((current) => (current === photos.length - 1 ? 0 : current + 1))}
            className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
          >
            <ChevronRightIcon />
          </button>
        </>
      )}

      <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent p-4 text-white">
        <h2 className="truncate text-lg font-bold">{name}</h2>
        {locationLabel && <p className="text-sm text-white/80">{locationLabel}</p>}
        {languagesLabel && <p className="text-sm text-white/80">Idiomas: {languagesLabel}</p>}
        {tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span key={tag} className="rounded-full bg-white/20 px-2 py-0.5 text-xs text-white">
                {tag}
              </span>
            ))}
          </div>
        )}
        {bio && <p className="mt-2 line-clamp-2 text-xs text-white/90">{bio}</p>}
      </div>
    </div>
  )
}

type Step = 'name' | 'birthdate' | 'location' | 'about' | 'goals' | 'languages' | 'photos' | 'bio' | 'rest' | 'done'

export function OnboardingPage() {
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')
  const [birthdate, setBirthdate] = useState('')
  const [birthDay, setBirthDay] = useState('')
  const [birthMonth, setBirthMonth] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [birthdateError, setBirthdateError] = useState<string | null>(null)
  const [country, setCountry] = useState<Country | null>(null)
  const [countryQuery, setCountryQuery] = useState('')
  const [detectedCity, setDetectedCity] = useState('')
  const [isLocating, setIsLocating] = useState(false)
  const [locationNotice, setLocationNotice] = useState<string | null>(null)
  const [gender, setGender] = useState<Gender | null>(null)
  const [bio, setBio] = useState('')
  const [preferredGenders, setPreferredGenders] = useState<Gender[]>(['MALE', 'FEMALE'])
  const [minAge, setMinAge] = useState(18)
  const [maxAge, setMaxAge] = useState(45)
  const [maxDistanceKm, setMaxDistanceKm] = useState(50)
  const [interestIds, setInterestIds] = useState<string[]>([])
  const [customTags, setCustomTags] = useState<string[]>([])
  const [interestCatalog, setInterestCatalog] = useState<Interest[]>([])
  const [intentions, setIntentions] = useState<Intention[]>([])
  const [primaryLanguage, setPrimaryLanguage] = useState('')
  const [otherLanguages, setOtherLanguages] = useState<string[]>([])
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [isExtracting, setIsExtracting] = useState(false)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (step !== 'location' || country) return

    if (!navigator.geolocation) {
      setLocationNotice('Tu navegador no soporta geolocalización — búscala abajo.')
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords
        setLocation({ lat: latitude, lng: longitude })
        try {
          const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=es`,
          )
          const data: BigDataCloudResult = await res.json()
          if (data.countryName && data.countryCode) {
            setCountry({ code: data.countryCode, name: data.countryName })
            setCountryQuery(data.countryName)
          }
          if (data.city) setDetectedCity(data.city)
        } catch {
          setLocationNotice('No pudimos detectar tu ubicación automáticamente, búscala abajo.')
        } finally {
          setIsLocating(false)
        }
      },
      () => {
        setLocationNotice('No pudimos detectar tu ubicación automáticamente, búscala abajo.')
        setIsLocating(false)
      },
    )
  }, [step])

  useEffect(() => {
    if (step !== 'done') return
    api
      .get<Interest[]>('/interests')
      .then((res) => setInterestCatalog(res.data))
      .catch(() => undefined)
  }, [step])

  async function uploadPhotoFile(file: File) {
    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setError('Solo se permiten fotos JPG o PNG.')
      return
    }
    if (file.size > MAX_PHOTO_SIZE_BYTES) {
      setError('La foto no puede pesar más de 10 MB.')
      return
    }

    setIsUploading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('photo', file)
      const { data } = await api.post<Photo>('/profile/photos', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setPhotos((current) => [...current, data])
    } catch {
      setError('No se pudo subir la foto.')
    } finally {
      setIsUploading(false)
    }
  }

  async function handlePhotoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) await uploadPhotoFile(file)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handlePhotoDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    setIsDraggingOver(false)
    const file = event.dataTransfer.files?.[0]
    if (file) uploadPhotoFile(file)
  }

  async function handleDeletePhoto(photoId: string) {
    setPhotos((current) => current.filter((p) => p.id !== photoId))
    try {
      await api.delete(`/profile/photos/${photoId}`)
    } catch {
      setError('No se pudo eliminar la foto.')
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const payload: ProfileUpdateInput = {
        name,
        birthdate,
        // 'about' step's Continuar is disabled until gender is picked, so this is
        // always set by the time handleSubmit (the last step) can run.
        gender: gender as Gender,
        bio,
        country: country?.name,
        city: detectedCity || undefined,
        lat: location?.lat,
        lng: location?.lng,
        preferredGenders,
        minAge,
        maxAge,
        maxDistanceKm,
        interestIds,
        customTags,
        intentions,
        primaryLanguage: primaryLanguage || undefined,
        otherLanguages,
      }
      await api.put('/profile/me', payload)
      navigate('/discover')
    } catch {
      setError('No se pudo guardar tu perfil. Intenta de nuevo.')
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleBirthdateSubmit(event: FormEvent) {
    event.preventDefault()
    setBirthdateError(null)

    const day = Number(birthDay)
    const month = Number(birthMonth)
    const year = Number(birthYear)
    const date = new Date(year, month - 1, day)

    const isRealDate =
      date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    if (!isRealDate) {
      setBirthdateError('Ingresa una fecha válida.')
      return
    }

    const today = new Date()
    const minBirthdate = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate())
    if (date > minBirthdate) {
      setBirthdateError('Debes tener al menos 18 años para usar Latin-love.com.')
      return
    }

    setBirthdate(
      `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    )
    setStep('location')
  }

  function handleLocationSubmit(event: FormEvent) {
    event.preventDefault()
    setStep('about')
  }

  function handleAboutSubmit(event: FormEvent) {
    event.preventDefault()
    setStep('goals')
  }

  function toggleIntention(value: Intention) {
    setIntentions((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    )
  }

  function handleGoalsSubmit(event: FormEvent) {
    event.preventDefault()
    setStep('languages')
  }

  function toggleOtherLanguage(code: string) {
    setOtherLanguages((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
    )
  }

  function handleLanguagesSubmit(event: FormEvent) {
    event.preventDefault()
    setStep('photos')
  }

  function handlePhotosSubmit(event: FormEvent) {
    event.preventDefault()
    setStep('bio')
  }

  async function handleBioSubmit(event: FormEvent) {
    event.preventDefault()

    if (bio.trim()) {
      setIsExtracting(true)
      try {
        const { data } = await api.post<{ interestIds: string[]; customTags: string[] }>(
          '/profile/extract-interests',
          { bio },
        )
        setInterestIds((current) => Array.from(new Set([...current, ...data.interestIds])))
        setCustomTags((current) => Array.from(new Set([...current, ...data.customTags])))
      } catch {
        // Mejora opcional: si falla, el usuario simplemente no ve sugerencias precargadas
        // en el siguiente paso, pero puede seguir agregando sus gustos a mano igual.
      } finally {
        setIsExtracting(false)
      }
    }

    setStep('rest')
  }

  function handleRestSubmit(event: FormEvent) {
    event.preventDefault()
    setStep('done')
  }

  function goBack() {
    if (step === 'name') navigate('/')
    else if (step === 'birthdate') setStep('name')
    else if (step === 'location') setStep('birthdate')
    else if (step === 'about') setStep('location')
    else if (step === 'goals') setStep('about')
    else if (step === 'languages') setStep('goals')
    else if (step === 'photos') setStep('languages')
    else if (step === 'bio') setStep('photos')
    else if (step === 'rest') setStep('bio')
    else setStep('rest')
  }

  if (
    step === 'name' ||
    step === 'birthdate' ||
    step === 'location' ||
    step === 'about' ||
    step === 'goals' ||
    step === 'languages' ||
    step === 'photos' ||
    step === 'bio' ||
    step === 'done'
  ) {
    return (
      <div className="min-h-screen bg-white px-8 py-8 sm:px-14">
        <Link to="/">
          <BrandMark />
        </Link>
        <BackButton onClick={goBack} />

        <div className="mx-auto mt-16 max-w-xl">
          {step === 'name' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                ¿Como te llamas?
              </h1>
              <p className="mt-3 text-gray-700">Este será el nombre que aparecerá en tu perfil.</p>

              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  setStep('birthdate')
                }}
                className="mt-8 max-w-sm"
              >
                <label className="block text-sm font-medium text-gray-700">Nombre completo</label>
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Escribe tu nombre"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-brand-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700"
                >
                  Continuar
                </button>
              </form>
            </>
          ) : step === 'birthdate' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                ¿Cuándo naciste?
              </h1>
              <p className="mt-3 text-gray-700">
                Tu edad aparecerá en tu perfil, pero tu fecha de nacimiento nunca será pública.
              </p>

              <form onSubmit={handleBirthdateSubmit} className="mt-8 max-w-sm">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Día</label>
                    <input
                      required
                      type="number"
                      min={1}
                      max={31}
                      value={birthDay}
                      onChange={(event) => setBirthDay(event.target.value)}
                      placeholder="00"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-3 focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Mes</label>
                    <select
                      required
                      value={birthMonth}
                      onChange={(event) => setBirthMonth(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-3 focus:border-brand-500 focus:outline-none"
                    >
                      <option value="" disabled>
                        Seleccionar
                      </option>
                      {MONTHS.map((label, index) => (
                        <option key={label} value={index + 1}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Año</label>
                    <input
                      required
                      type="number"
                      min={1900}
                      max={new Date().getFullYear()}
                      value={birthYear}
                      onChange={(event) => setBirthYear(event.target.value)}
                      placeholder="00"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-3 focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                </div>

                {birthdateError && <p className="mt-3 text-sm text-red-500">{birthdateError}</p>}

                <button
                  type="submit"
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700"
                >
                  Continuar
                </button>
              </form>
            </>
          ) : step === 'location' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                ¿Desde dónde estás?
              </h1>
              <p className="mt-3 text-center text-gray-700">
                Queremos ayudarte a descubrir personas de todo el mundo.
              </p>

              <form onSubmit={handleLocationSubmit} className="mx-auto mt-8 max-w-sm">
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    <SearchIcon />
                  </span>
                  <input
                    required
                    value={countryQuery}
                    onChange={(event) => {
                      setCountryQuery(event.target.value)
                      setCountry(null)
                    }}
                    placeholder={isLocating ? 'Detectando tu ubicación...' : 'Busca tu país'}
                    className="w-full rounded-lg border border-gray-300 py-3 pl-10 pr-4 focus:border-brand-500 focus:outline-none"
                  />
                  {!country && countryQuery.trim() && (
                    <ul className="absolute z-10 mt-1 w-full rounded-lg border border-gray-200 bg-white py-1 text-left shadow-lg">
                      {searchCountries(countryQuery).map((candidate) => (
                        <li key={candidate.code}>
                          <button
                            type="button"
                            onClick={() => {
                              setCountry(candidate)
                              setCountryQuery(candidate.name)
                            }}
                            className="w-full px-4 py-2 text-left text-sm hover:bg-brand-50"
                          >
                            {candidate.name}
                          </button>
                        </li>
                      ))}
                      {searchCountries(countryQuery).length === 0 && (
                        <li className="px-4 py-2 text-sm text-gray-400">Ningún país coincide.</li>
                      )}
                    </ul>
                  )}
                </div>

                {locationNotice && <p className="mt-3 text-sm text-gray-500">{locationNotice}</p>}

                <button
                  type="submit"
                  disabled={!country}
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  Continuar
                </button>
              </form>
            </>
          ) : step === 'about' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                Cuéntanos un poco sobre ti.
              </h1>

              <form onSubmit={handleAboutSubmit} className="mt-8 max-w-sm">
                <p className="text-sm font-bold text-gray-900">Soy</p>
                <div className="mt-2 flex gap-2">
                  <PillButton label="Mujer" active={gender === 'FEMALE'} onClick={() => setGender('FEMALE')} />
                  <PillButton label="Hombre" active={gender === 'MALE'} onClick={() => setGender('MALE')} />
                </div>

                <p className="mt-6 text-sm font-bold text-gray-900">Estoy interesado/a en</p>
                <div className="mt-2 flex gap-2">
                  <PillButton
                    label="Mujer"
                    active={preferredGenders.length === 1 && preferredGenders[0] === 'FEMALE'}
                    onClick={() => setPreferredGenders(['FEMALE'])}
                  />
                  <PillButton
                    label="Hombre"
                    active={preferredGenders.length === 1 && preferredGenders[0] === 'MALE'}
                    onClick={() => setPreferredGenders(['MALE'])}
                  />
                  <PillButton
                    label="Todos"
                    active={preferredGenders.length === 2}
                    onClick={() => setPreferredGenders(['MALE', 'FEMALE'])}
                  />
                </div>

                <button
                  type="submit"
                  disabled={!gender || preferredGenders.length === 0}
                  className="mt-8 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  Continuar
                </button>
              </form>
            </>
          ) : step === 'goals' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                ¿Qué te gustaría encontrar?
              </h1>
              <p className="mt-3 text-gray-700">
                Cuéntanos qué tipo de conexión estás buscando. Puedes elegir más de una.
              </p>

              <form onSubmit={handleGoalsSubmit} className="mt-8">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {INTENTION_OPTIONS.map((option) => (
                    <IntentionCard
                      key={option.value}
                      icon={option.icon}
                      title={option.title}
                      description={option.description}
                      active={intentions.includes(option.value)}
                      onClick={() => toggleIntention(option.value)}
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={intentions.length === 0}
                  className="mt-8 w-full max-w-sm rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  Continuar
                </button>
              </form>
            </>
          ) : step === 'languages' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                ¿Qué idiomas hablas?
              </h1>
              <p className="mt-3 text-gray-700">
                No importa si tú y tu match hablan idiomas diferentes.
              </p>

              <form onSubmit={handleLanguagesSubmit} className="mt-8 max-w-sm">
                <label className="block text-sm font-medium text-gray-700">Idioma principal</label>
                <select
                  required
                  value={primaryLanguage}
                  onChange={(event) => {
                    const code = event.target.value
                    setPrimaryLanguage(code)
                    setOtherLanguages((current) => current.filter((item) => item !== code))
                  }}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-brand-500 focus:outline-none"
                >
                  <option value="" disabled>
                    Selecciona tu idioma principal
                  </option>
                  {LANGUAGES.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.name}
                    </option>
                  ))}
                </select>

                <p className="mt-6 text-sm font-bold text-gray-900">Otros idiomas</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {LANGUAGES.filter((language) => language.code !== primaryLanguage).map((language) => (
                    <PillButton
                      key={language.code}
                      label={language.name}
                      active={otherLanguages.includes(language.code)}
                      onClick={() => toggleOtherLanguage(language.code)}
                    />
                  ))}
                </div>

                <div className="mt-6 rounded-xl border border-brand-300 bg-white p-5">
                  <p className="text-xl">✨</p>
                  <p className="mt-2 text-sm font-bold text-gray-900">Habla sin barreras</p>
                  <p className="mt-1 text-sm text-gray-600">
                    Nuestra IA puede traducir tus conversaciones en tiempo real para ayudarte a
                    conectar con personas que hablan otro idioma.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={!primaryLanguage}
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  Continuar
                </button>
              </form>
            </>
          ) : step === 'photos' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                Muéstranos quién eres.
              </h1>
              <p className="mt-3 text-center text-gray-700">
                Una buena foto puede ser el comienzo de una gran conversación.
              </p>

              <form onSubmit={handlePhotosSubmit} className="mx-auto mt-8 max-w-sm">
                {photos.length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-3">
                    {photos.map((photo) => (
                      <div key={photo.id} className="relative h-24 w-24 overflow-hidden rounded-lg">
                        <img src={photo.url} alt="" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(photo.id)}
                          className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(event) => {
                    event.preventDefault()
                    setIsDraggingOver(true)
                  }}
                  onDragLeave={() => setIsDraggingOver(false)}
                  onDrop={handlePhotoDrop}
                  className={`flex w-full flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition ${
                    isDraggingOver ? 'border-brand-500 bg-brand-50' : 'border-brand-300'
                  }`}
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-3xl font-light text-brand-300">
                    +
                  </span>
                  <p className="mt-4 text-sm font-bold text-gray-900">
                    {isUploading ? 'Subiendo...' : 'Arrastra tu foto o haz clic para elegirla'}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">JPG o PNG, hasta 10 MB.</p>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />

                <p className="mt-6 text-sm font-bold text-gray-900">Recomendaciones</p>
                <ul className="mt-2 list-none space-y-1 text-sm text-gray-600">
                  <li>Adjunta unas 5 fotografías</li>
                  <li>Tu rostro debe verse claramente.</li>
                  <li>Evita fotos demasiado oscuras.</li>
                  <li>Puedes agregar más fotos después.</li>
                </ul>

                {error && <p className="mt-3 text-sm text-red-500">{error}</p>}

                <button
                  type="submit"
                  disabled={photos.length === 0 || isUploading}
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  Continuar
                </button>
              </form>
            </>
          ) : step === 'bio' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                Cuéntanos algo sobre ti.
              </h1>
              <p className="mt-3 text-center text-gray-700">
                Comparte algo que ayude a iniciar una conversación.
              </p>

              <form onSubmit={handleBioSubmit} className="mx-auto mt-8 max-w-sm">
                <textarea
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  rows={4}
                  placeholder="Déjanos una descripción que las demás personas puedan ver y conocer algo de ti ..."
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={isExtracting}
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isExtracting ? 'Analizando tu descripción...' : 'Continuar'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                ¡Ya estás listo para conectar 💕!
              </h1>
              <p className="mt-3 text-center text-gray-700">
                Tu perfil está listo. Ahora podemos empezar a descubrir personas que podrían
                interesarte.
              </p>

              <form onSubmit={handleSubmit} className="mx-auto mt-8 max-w-sm">
                <ProfilePreviewCard
                  photos={photos}
                  name={name}
                  locationLabel={
                    country
                      ? `${countryCodeToFlagEmoji(country.code)} ${
                          detectedCity ? `${detectedCity}, ${country.name}` : country.name
                        }`
                      : ''
                  }
                  languagesLabel={
                    primaryLanguage
                      ? [primaryLanguage, ...otherLanguages]
                          .map((code) => LANGUAGES.find((language) => language.code === code)?.spanishName ?? code)
                          .join(' - ')
                      : ''
                  }
                  tags={[
                    ...interestIds
                      .map((id) => interestCatalog.find((interest) => interest.id === id)?.label)
                      .filter((label): label is string => Boolean(label)),
                    ...customTags,
                  ]}
                  bio={bio}
                />

                {error && <p className="mt-3 text-sm text-red-500">{error}</p>}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Guardando...' : 'Descubrir personas'}
                </button>
                <p className="mt-3 text-center text-xs text-gray-400 italic">
                  Te mostraremos personas con intereses en común, no promesas de compatibilidad.
                </p>
              </form>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:px-4">
      <Link to="/">
        <BrandMark />
      </Link>
      <BackButton onClick={goBack} />

      <h1 className="mt-8 text-2xl font-extrabold text-brand-600">Completa tu perfil</h1>
      <p className="mt-1 text-gray-500">Esta información nos ayuda a encontrar tus mejores matches.</p>

      <form onSubmit={handleRestSubmit} className="mt-6 flex flex-col gap-5">
        <div>
          <label className="block text-sm font-medium text-gray-700">Tus gustos</label>
          <div className="mt-1">
            <InterestPicker
              interestIds={interestIds}
              customTags={customTags}
              onChange={(nextInterestIds, nextCustomTags) => {
                setInterestIds(nextInterestIds)
                setCustomTags(nextCustomTags)
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700">Edad mín.</label>
            <input
              type="number"
              min={18}
              value={minAge}
              onChange={(event) => setMinAge(Number(event.target.value))}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Edad máx.</label>
            <input
              type="number"
              min={18}
              value={maxAge}
              onChange={(event) => setMaxAge(Number(event.target.value))}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Distancia (km)</label>
            <input
              type="number"
              min={1}
              value={maxDistanceKm}
              onChange={(event) => setMaxDistanceKm(Number(event.target.value))}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="rounded-lg bg-brand-500 px-4 py-3 font-semibold text-white hover:bg-brand-600"
        >
          Continuar
        </button>
      </form>
    </div>
  )
}
