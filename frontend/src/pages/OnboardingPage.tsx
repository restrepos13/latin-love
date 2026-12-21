import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { InterestPicker } from '../components/InterestPicker'
import { BrandMark } from '../components/BrandMark'
import { BackButton } from '../components/BackButton'
import { searchCountries, type Country } from '../lib/countries'
import { LANGUAGES } from '../lib/languages'
import { INTENTION_OPTIONS } from '../lib/intentions'
import { formatLocationLabel } from '../lib/location'
import { TranslationTeaserCard } from '../components/TranslationTeaserCard'
import { ChevronLeftIcon, ChevronRightIcon } from '../components/icons'
import type { Gender, Intention, Interest, Photo, ProfileUpdateInput } from '../types'

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

// Claves para traducir MONTHS vía t(`birthdate.months.${MONTH_KEYS[index]}`)
const MONTH_KEYS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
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
      className={`flex flex-col rounded-xl border p-4 text-start transition ${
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
  const { t } = useTranslation('onboarding')
  const [photoIndex, setPhotoIndex] = useState(0)
  const photo = photos[photoIndex]

  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-gray-100">
      {photo ? (
        <img src={photo.url} alt={name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-gray-400">{t('profilePreview.noPhoto')}</div>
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
        {languagesLabel && (
          <p className="text-sm text-white/80">{t('profilePreview.languagesLabel', { languages: languagesLabel })}</p>
        )}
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
  const { t } = useTranslation('onboarding')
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
  const [photoWarning, setPhotoWarning] = useState<string | null>(null)

  useEffect(() => {
    if (step !== 'location' || country) return

    if (!navigator.geolocation) {
      setLocationNotice(t('location.noGeolocation'))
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
          setLocationNotice(t('location.detectFailed'))
        } finally {
          setIsLocating(false)
        }
      },
      () => {
        setLocationNotice(t('location.detectFailed'))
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
      setError(t('photos.errors.invalidType'))
      return
    }
    if (file.size > MAX_PHOTO_SIZE_BYTES) {
      setError(t('photos.errors.tooLarge'))
      return
    }

    setIsUploading(true)
    setError(null)
    setPhotoWarning(null)
    try {
      const formData = new FormData()
      formData.append('photo', file)
      const { data } = await api.post<Photo & { noFaceDetected?: boolean }>('/profile/photos', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setPhotos((current) => [...current, data])
      if (data.noFaceDetected) setPhotoWarning(t('photos.warnings.noFaceDetected'))
    } catch {
      setError(t('photos.errors.uploadFailed'))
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
    // Optimista, pero con reversa: si el borrado falla en el servidor, la
    // foto vuelve a aparecer en su posición original — antes se quedaba
    // "borrada" en pantalla aunque el servidor la hubiera conservado, sin
    // forma de saber cuál de las dos versiones era la real.
    const removedIndex = photos.findIndex((p) => p.id === photoId)
    const removedPhoto = photos[removedIndex]
    setPhotos((current) => current.filter((p) => p.id !== photoId))
    try {
      await api.delete(`/profile/photos/${photoId}`)
    } catch {
      setError(t('photos.errors.deleteFailed'))
      if (removedPhoto) {
        setPhotos((current) => {
          const next = current.slice()
          next.splice(removedIndex, 0, removedPhoto)
          return next
        })
      }
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    // Si esto llega a pasar, discovery/eligibility.ts arma un rango de
    // fechas imposible y Descubrir se queda sin mostrar perfiles para
    // siempre, sin ningún aviso de por qué — mejor cortarlo acá.
    if (minAge > maxAge) {
      setError(t('done.errors.minAgeGreaterThanMax'))
      return
    }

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
        // Se define después, desde "Filtros avanzados" en Descubrir — un
        // perfil recién creado no tiene ninguna preferencia de esto todavía.
        requireVerifiedMatches: false,
      }
      await api.put('/profile/me', payload)
      navigate('/discover')
    } catch {
      setError(t('done.errors.saveFailed'))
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
      setBirthdateError(t('birthdate.errors.invalidDate'))
      return
    }

    const today = new Date()
    const minBirthdate = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate())
    if (date > minBirthdate) {
      setBirthdateError(t('birthdate.errors.tooYoung'))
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
                {t('name.title')}
              </h1>
              <p className="mt-3 text-gray-700">{t('name.subtitle')}</p>

              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  setStep('birthdate')
                }}
                className="mt-8 max-w-sm"
              >
                <label className="block text-sm font-medium text-gray-700">{t('name.label')}</label>
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={t('name.placeholder')}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-brand-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700"
                >
                  {t('common.continue')}
                </button>
              </form>
            </>
          ) : step === 'birthdate' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('birthdate.title')}
              </h1>
              <p className="mt-3 text-gray-700">
                {t('birthdate.subtitle')}
              </p>

              <form onSubmit={handleBirthdateSubmit} className="mt-8 max-w-sm">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">{t('birthdate.day')}</label>
                    <input
                      required
                      type="number"
                      min={1}
                      max={31}
                      value={birthDay}
                      onChange={(event) => setBirthDay(event.target.value)}
                      placeholder={t('birthdate.dayPlaceholder')}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-3 focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">{t('birthdate.month')}</label>
                    <select
                      required
                      value={birthMonth}
                      onChange={(event) => setBirthMonth(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-3 focus:border-brand-500 focus:outline-none"
                    >
                      <option value="" disabled>
                        {t('birthdate.selectMonth')}
                      </option>
                      {MONTHS.map((label, index) => (
                        <option key={label} value={index + 1}>
                          {t(`birthdate.months.${MONTH_KEYS[index]}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">{t('birthdate.year')}</label>
                    <input
                      required
                      type="number"
                      min={1900}
                      max={new Date().getFullYear()}
                      value={birthYear}
                      onChange={(event) => setBirthYear(event.target.value)}
                      placeholder={t('birthdate.yearPlaceholder')}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-3 focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                </div>

                {birthdateError && <p className="mt-3 text-sm text-red-500">{birthdateError}</p>}

                <button
                  type="submit"
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700"
                >
                  {t('common.continue')}
                </button>
              </form>
            </>
          ) : step === 'location' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('location.title')}
              </h1>
              <p className="mt-3 text-center text-gray-700">
                {t('location.subtitle')}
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
                    placeholder={isLocating ? t('location.detecting') : t('location.searchPlaceholder')}
                    className="w-full rounded-lg border border-gray-300 py-3 pl-10 pr-4 focus:border-brand-500 focus:outline-none"
                  />
                  {!country && countryQuery.trim() && (
                    <ul className="absolute z-10 mt-1 w-full rounded-lg border border-gray-200 bg-white py-1 text-start shadow-lg">
                      {searchCountries(countryQuery).map((candidate) => (
                        <li key={candidate.code}>
                          <button
                            type="button"
                            onClick={() => {
                              setCountry(candidate)
                              setCountryQuery(candidate.name)
                            }}
                            className="w-full px-4 py-2 text-start text-sm hover:bg-brand-50"
                          >
                            {candidate.name}
                          </button>
                        </li>
                      ))}
                      {searchCountries(countryQuery).length === 0 && (
                        <li className="px-4 py-2 text-sm text-gray-400">{t('location.noMatch')}</li>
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
                  {t('common.continue')}
                </button>
              </form>
            </>
          ) : step === 'about' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('about.title')}
              </h1>

              <form onSubmit={handleAboutSubmit} className="mt-8 max-w-sm">
                <p className="text-sm font-bold text-gray-900">{t('about.iAm')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <PillButton label={t('about.genders.female')} active={gender === 'FEMALE'} onClick={() => setGender('FEMALE')} />
                  <PillButton label={t('about.genders.male')} active={gender === 'MALE'} onClick={() => setGender('MALE')} />
                  <PillButton label={t('about.genders.trans')} active={gender === 'TRANS'} onClick={() => setGender('TRANS')} />
                  <PillButton label={t('about.genders.other')} active={gender === 'OTHER'} onClick={() => setGender('OTHER')} />
                </div>

                <p className="mt-6 text-sm font-bold text-gray-900">{t('about.interestedIn')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <PillButton
                    label={t('about.genders.female')}
                    active={preferredGenders.length === 1 && preferredGenders[0] === 'FEMALE'}
                    onClick={() => setPreferredGenders(['FEMALE'])}
                  />
                  <PillButton
                    label={t('about.genders.male')}
                    active={preferredGenders.length === 1 && preferredGenders[0] === 'MALE'}
                    onClick={() => setPreferredGenders(['MALE'])}
                  />
                  <PillButton
                    label={t('about.genders.trans')}
                    active={preferredGenders.length === 1 && preferredGenders[0] === 'TRANS'}
                    onClick={() => setPreferredGenders(['TRANS'])}
                  />
                  <PillButton
                    label={t('about.genders.other')}
                    active={preferredGenders.length === 1 && preferredGenders[0] === 'OTHER'}
                    onClick={() => setPreferredGenders(['OTHER'])}
                  />
                  <PillButton
                    label={t('about.genders.all')}
                    active={preferredGenders.length === 4}
                    onClick={() => setPreferredGenders(['MALE', 'FEMALE', 'TRANS', 'OTHER'])}
                  />
                </div>

                <button
                  type="submit"
                  disabled={!gender || preferredGenders.length === 0}
                  className="mt-8 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {t('common.continue')}
                </button>
              </form>
            </>
          ) : step === 'goals' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('goals.title')}
              </h1>
              <p className="mt-3 text-gray-700">
                {t('goals.subtitle')}
              </p>

              <form onSubmit={handleGoalsSubmit} className="mt-8">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {INTENTION_OPTIONS.map((option) => (
                    <IntentionCard
                      key={option.value}
                      icon={option.icon}
                      title={t(option.titleKey)}
                      description={t(option.descriptionKey)}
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
                  {t('common.continue')}
                </button>
              </form>
            </>
          ) : step === 'languages' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('languages.title')}
              </h1>
              <p className="mt-3 text-gray-700">
                {t('languages.subtitle')}
              </p>

              <form onSubmit={handleLanguagesSubmit} className="mt-8 max-w-sm">
                <label className="block text-sm font-medium text-gray-700">{t('languages.primaryLabel')}</label>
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
                    {t('languages.primaryPlaceholder')}
                  </option>
                  {LANGUAGES.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.name}
                    </option>
                  ))}
                </select>

                <p className="mt-6 text-sm font-bold text-gray-900">{t('languages.otherLabel')}</p>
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

                <div className="mt-6">
                  <TranslationTeaserCard
                    title={t('languages.teaserTitle')}
                    description={t('languages.teaserDescription')}
                  />
                </div>

                <button
                  type="submit"
                  disabled={!primaryLanguage}
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {t('common.continue')}
                </button>
              </form>
            </>
          ) : step === 'photos' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('photos.title')}
              </h1>
              <p className="mt-3 text-center text-gray-700">
                {t('photos.subtitle')}
              </p>

              <form onSubmit={handlePhotosSubmit} className="mx-auto mt-8 max-w-sm">
                {photos.length > 0 && (
                  <div className="mb-4 flex flex-wrap gap-3">
                    {photos.map((photo) => (
                      <div key={photo.id} className="relative h-24 w-24 overflow-hidden rounded-lg">
                        <img src={photo.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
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
                    {isUploading ? t('photos.uploading') : t('photos.dropInstructions')}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">{t('photos.formatHint')}</p>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />

                <p className="mt-6 text-sm font-bold text-gray-900">{t('photos.recommendationsTitle')}</p>
                <ul className="mt-2 list-none space-y-1 text-sm text-gray-600">
                  <li>{t('photos.recommendations.count')}</li>
                  <li>{t('photos.recommendations.faceVisible')}</li>
                  <li>{t('photos.recommendations.avoidDark')}</li>
                  <li>{t('photos.recommendations.addMoreLater')}</li>
                </ul>

                {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
                {photoWarning && <p className="mt-3 text-sm text-amber-600">{photoWarning}</p>}

                <button
                  type="submit"
                  disabled={photos.length === 0 || isUploading}
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {t('common.continue')}
                </button>
              </form>
            </>
          ) : step === 'bio' ? (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('bio.title')}
              </h1>
              <p className="mt-3 text-center text-gray-700">
                {t('bio.subtitle')}
              </p>

              <form onSubmit={handleBioSubmit} className="mx-auto mt-8 max-w-sm">
                <textarea
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  rows={4}
                  placeholder={t('bio.placeholder')}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={isExtracting}
                  className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isExtracting ? t('bio.analyzing') : t('common.continue')}
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
                {t('done.title')}
              </h1>
              <p className="mt-3 text-center text-gray-700">
                {t('done.subtitle')}
              </p>

              <form onSubmit={handleSubmit} className="mx-auto mt-8 max-w-sm">
                <ProfilePreviewCard
                  photos={photos}
                  name={name}
                  locationLabel={formatLocationLabel(country?.name, detectedCity)}
                  languagesLabel={
                    primaryLanguage
                      ? [primaryLanguage, ...otherLanguages]
                          .map((code) =>
                            LANGUAGES.some((language) => language.code === code)
                              ? t(`common:languageNames.${code}`)
                              : code,
                          )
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
                  {isSubmitting ? t('done.saving') : t('done.submit')}
                </button>
                <p className="mt-3 text-center text-xs text-gray-400 italic">
                  {t('done.disclaimer')}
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

      <h1 className="mt-8 text-2xl font-extrabold text-brand-600">{t('rest.title')}</h1>
      <p className="mt-1 text-gray-500">{t('rest.subtitle')}</p>

      <form onSubmit={handleRestSubmit} className="mt-6 flex flex-col gap-5">
        <div>
          <label className="block text-sm font-medium text-gray-700">{t('rest.interestsLabel')}</label>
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
            <label className="block text-sm font-medium text-gray-700">{t('rest.minAgeLabel')}</label>
            <input
              type="number"
              min={18}
              max={99}
              value={minAge}
              onChange={(event) => setMinAge(Number(event.target.value))}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">{t('rest.maxAgeLabel')}</label>
            <input
              type="number"
              min={18}
              max={99}
              value={maxAge}
              onChange={(event) => setMaxAge(Number(event.target.value))}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">{t('rest.distanceLabel')}</label>
            <input
              type="number"
              min={1}
              max={20000}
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
          {t('common.continue')}
        </button>
      </form>
    </div>
  )
}
