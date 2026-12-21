import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AppShell } from '../components/AppShell'
import { InterestPicker } from '../components/InterestPicker'
import { PhotoPlaceholder } from '../components/PhotoPlaceholder'
import { ChevronLeftIcon, ChevronRightIcon } from '../components/icons'
import { api } from '../lib/api'
import { LANGUAGES } from '../lib/languages'
import { formatLocationLabel } from '../lib/location'
import { INTENTION_OPTIONS } from '../lib/intentions'
import { calculateAge } from '../lib/age'
import type { Gender, Intention, Interest, Orientation, Photo, Profile, ProfileUpdateInput } from '../types'

const GENDER_OPTIONS: Gender[] = ['MALE', 'FEMALE', 'TRANS', 'OTHER']
const ORIENTATION_OPTIONS: Orientation[] = ['HETEROSEXUAL', 'HOMOSEXUAL', 'BISEXUAL', 'OTHER']
// Puramente visual: cuántas casillas muestra la cuadrícula de fotos antes de
// que todas estén llenas. No es un tope real — si alguien ya tiene más
// (ej. datos de prueba), se muestran todas igual, solo no se ofrecen "+" de más.
const PHOTO_GRID_SIZE = 6

interface CompletenessResult {
  percent: number
  missingPhotos: number
  nextStep: string | null
}

// Cada campo real completado pesa igual salvo las fotos, que dominan la
// métrica (son lo primero que ve cualquiera) — hasta PHOTO_GRID_SIZE, cada
// una de más ya no suma. `nextStep` siempre apunta a lo que más rápido sube
// el número, no solo lo primero que esté vacío.
function computeCompleteness(
  profile: {
    bio: string
    photos: Photo[]
    interestIds: string[]
    customTags: string[]
    primaryLanguage: string | null
    intentions: Intention[]
    city: string | null
  },
  t: (key: string, options?: Record<string, unknown>) => string,
): CompletenessResult {
  const PHOTO_WEIGHT = 40
  const FIELD_WEIGHT = 12 // 5 campos * 12 = 60, + 40 de fotos = 100

  const photoScore = Math.min(profile.photos.length, PHOTO_GRID_SIZE) / PHOTO_GRID_SIZE
  const fieldsFilled = [
    profile.bio.trim().length > 0,
    profile.interestIds.length > 0 || profile.customTags.length > 0,
    Boolean(profile.primaryLanguage),
    profile.intentions.length > 0,
    Boolean(profile.city),
  ]
  const fieldScore = fieldsFilled.filter(Boolean).length * FIELD_WEIGHT

  const percent = Math.round(photoScore * PHOTO_WEIGHT + fieldScore)
  const missingPhotos = Math.max(0, PHOTO_GRID_SIZE - profile.photos.length)

  let nextStep: string | null = null
  if (missingPhotos > 0) {
    nextStep =
      missingPhotos === 1
        ? t('completeness.onePhotoMore')
        : t('completeness.morePhotos', { count: missingPhotos })
  } else if (!fieldsFilled[0]) {
    nextStep = t('completeness.bio')
  } else if (!fieldsFilled[1]) {
    nextStep = t('completeness.interests')
  } else if (!fieldsFilled[2]) {
    nextStep = t('completeness.language')
  } else if (!fieldsFilled[3]) {
    nextStep = t('completeness.intentions')
  } else if (!fieldsFilled[4]) {
    nextStep = t('completeness.city')
  }

  return { percent: Math.min(100, percent), missingPhotos, nextStep }
}

function PlusIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function EditIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M13.5 3.5l3 3L6 17H3v-3z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function ProfilePage() {
  const { t } = useTranslation('profile')
  const GENDER_LABEL: Record<Gender, string> = {
    FEMALE: t('genders.female'),
    MALE: t('genders.male'),
    TRANS: t('genders.trans'),
    OTHER: t('genders.other'),
  }
  const ORIENTATION_LABEL: Record<Orientation, string> = {
    HETEROSEXUAL: t('orientations.heterosexual'),
    HOMOSEXUAL: t('orientations.homosexual'),
    BISEXUAL: t('orientations.bisexual'),
    OTHER: t('orientations.other'),
  }
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [isLoading, setIsLoading] = useState(true)
  const [name, setName] = useState('')
  const [birthdate, setBirthdate] = useState('')
  const [gender, setGender] = useState<Gender>('OTHER')
  const [orientation, setOrientation] = useState<Orientation | ''>('')
  const [bio, setBio] = useState('')
  const [country, setCountry] = useState<string | null>(null)
  const [city, setCity] = useState<string | null>(null)
  const [preferredGenders, setPreferredGenders] = useState<Gender[]>([])
  const [minAge, setMinAge] = useState(18)
  const [maxAge, setMaxAge] = useState(45)
  const [maxDistanceKm, setMaxDistanceKm] = useState(50)
  const [interestIds, setInterestIds] = useState<string[]>([])
  const [customTags, setCustomTags] = useState<string[]>([])
  const [intentions, setIntentions] = useState<Intention[]>([])
  const [primaryLanguage, setPrimaryLanguage] = useState('')
  const [otherLanguages, setOtherLanguages] = useState<string[]>([])
  const [requireVerifiedMatches, setRequireVerifiedMatches] = useState(false)
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [interestCatalog, setInterestCatalog] = useState<Interest[]>([])
  const [heroIndex, setHeroIndex] = useState(0)
  const [isUploading, setIsUploading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [photoWarning, setPhotoWarning] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    api
      .get<Profile>('/profile/me')
      .then((res) => {
        const profile = res.data
        setName(profile.name)
        setBirthdate(profile.birthdate?.slice(0, 10) ?? '')
        setGender(profile.gender)
        setOrientation(profile.orientation ?? '')
        setBio(profile.bio ?? '')
        setCountry(profile.country)
        setCity(profile.city)
        setPreferredGenders(profile.preferredGenders)
        setMinAge(profile.minAge)
        setMaxAge(profile.maxAge)
        setMaxDistanceKm(profile.maxDistanceKm)
        setInterestIds(profile.interestIds)
        setCustomTags(profile.customTags)
        setIntentions(profile.intentions)
        setPrimaryLanguage(profile.primaryLanguage ?? '')
        setOtherLanguages(profile.otherLanguages)
        setRequireVerifiedMatches(profile.requireVerifiedMatches)
        setPhotos(profile.photos)
        if (profile.lat !== null && profile.lng !== null) {
          setLocation({ lat: profile.lat, lng: profile.lng })
        }
      })
      .catch(() => setError(t('errors.loadFailed')))
      .finally(() => setIsLoading(false))
  }, [])

  useEffect(() => {
    api.get<Interest[]>('/interests').then((res) => setInterestCatalog(res.data))
  }, [])

  const age = useMemo(() => calculateAge(birthdate), [birthdate])
  const locationLabel = useMemo(() => formatLocationLabel(country, city), [country, city])
  const completeness = useMemo(
    () => computeCompleteness({ bio, photos, interestIds, customTags, primaryLanguage: primaryLanguage || null, intentions, city }, t),
    [bio, photos, interestIds, customTags, primaryLanguage, intentions, city, t],
  )
  const selectedInterests = useMemo(
    () => interestCatalog.filter((interest) => interestIds.includes(interest.id)),
    [interestCatalog, interestIds],
  )
  const heroPhoto = photos[Math.min(heroIndex, Math.max(photos.length - 1, 0))]

  function togglePreferredGender(value: Gender) {
    setPreferredGenders((current) =>
      current.includes(value) ? current.filter((g) => g !== value) : [...current, value],
    )
  }

  function toggleIntention(value: Intention) {
    setIntentions((current) =>
      current.includes(value) ? current.filter((i) => i !== value) : [...current, value],
    )
  }

  function toggleOtherLanguage(code: string) {
    setOtherLanguages((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
    )
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setError(t('errors.geolocationUnsupported'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setLocation({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => setError(t('errors.locationFailed')),
    )
  }

  async function handlePhotoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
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
      if (data.noFaceDetected) setPhotoWarning(t('errors.photoNoFaceWarning'))
    } catch {
      setError(t('errors.photoUploadFailed'))
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleDeletePhoto(photoId: string) {
    setPhotos((current) => current.filter((p) => p.id !== photoId))
    setHeroIndex(0)
    try {
      await api.delete(`/profile/photos/${photoId}`)
    } catch {
      setError(t('errors.photoDeleteFailed'))
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSaved(false)

    // Si esto llega a pasar, discovery/eligibility.ts arma un rango de
    // fechas imposible y Descubrir se queda sin mostrar perfiles para
    // siempre, sin ningún aviso de por qué — mejor cortarlo acá.
    if (minAge > maxAge) {
      setError(t('errors.ageRange'))
      return
    }

    setIsSaving(true)
    try {
      const payload: ProfileUpdateInput = {
        name,
        birthdate,
        gender,
        orientation: orientation || null,
        bio,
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
        // Esta página no la edita — solo la preserva tal como venía, para no
        // resetearla en silencio cada vez que se guarda el perfil desde acá
        // (se edita desde "Filtros avanzados" en Descubrir).
        requireVerifiedMatches,
      }
      await api.put('/profile/me', payload)
      setSaved(true)
      setMode('view')
    } catch {
      setError(t('errors.saveFailed'))
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <AppShell>
        <p className="p-6 text-gray-500">{t('loading')}</p>
      </AppShell>
    )
  }

  if (mode === 'edit') {
    return (
      <AppShell>
        <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMode('view')}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-600 hover:bg-gray-50"
              aria-label={t('back')}
            >
              <ChevronLeftIcon />
            </button>
            <h1 className="text-2xl font-extrabold text-brand-600">{t('edit.title')}</h1>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-5">
            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.photosLabel')}</label>
              <div className="mt-2 flex flex-wrap gap-3">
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
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="flex h-24 w-24 items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-sm text-gray-400 hover:border-brand-400"
                >
                  {isUploading ? '...' : t('edit.addPhotoButton')}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.nameLabel')}</label>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.birthdateLabel')}</label>
              <input
                required
                type="date"
                value={birthdate}
                onChange={(event) => setBirthdate(event.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.genderLabel')}</label>
              <select
                value={gender}
                onChange={(event) => setGender(event.target.value as Gender)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
              >
                {GENDER_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {GENDER_LABEL[option]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.orientationLabel')}</label>
              <select
                value={orientation}
                onChange={(event) => setOrientation(event.target.value as Orientation | '')}
                className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
              >
                <option value="">{t('edit.orientationPreferNotToSay')}</option>
                {ORIENTATION_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {ORIENTATION_LABEL[option]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.bioLabel')}</label>
              <textarea
                value={bio}
                onChange={(event) => setBio(event.target.value)}
                rows={3}
                className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.interestsLabel')}</label>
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

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.preferredGendersLabel')}</label>
              <div className="mt-1 flex gap-3">
                {GENDER_OPTIONS.map((option) => (
                  <label key={option} className="flex items-center gap-1 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={preferredGenders.includes(option)}
                      onChange={() => togglePreferredGender(option)}
                    />
                    {GENDER_LABEL[option]}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.intentionsLabel')}</label>
              <div className="mt-1 flex flex-wrap gap-3">
                {INTENTION_OPTIONS.map((option) => (
                  <label key={option.value} className="flex items-center gap-1 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={intentions.includes(option.value)}
                      onChange={() => toggleIntention(option.value)}
                    />
                    <span aria-hidden>{option.icon}</span>
                    {t(option.titleKey)}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.primaryLanguageLabel')}</label>
              <select
                value={primaryLanguage}
                onChange={(event) => {
                  const code = event.target.value
                  setPrimaryLanguage(code)
                  setOtherLanguages((current) => current.filter((item) => item !== code))
                }}
                className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
              >
                <option value="">{t('edit.primaryLanguageUnspecified')}</option>
                {LANGUAGES.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">{t('edit.otherLanguagesLabel')}</label>
              <div className="mt-1 flex flex-wrap gap-3">
                {LANGUAGES.filter((language) => language.code !== primaryLanguage).map((language) => (
                  <label key={language.code} className="flex items-center gap-1 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={otherLanguages.includes(language.code)}
                      onChange={() => toggleOtherLanguage(language.code)}
                    />
                    {language.name}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-sm font-medium text-gray-700">{t('edit.minAgeLabel')}</label>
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
                <label className="block text-sm font-medium text-gray-700">{t('edit.maxAgeLabel')}</label>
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
                <label className="block text-sm font-medium text-gray-700">{t('edit.distanceLabel')}</label>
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

            <div>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="text-sm font-semibold text-brand-600"
              >
                {location ? t('edit.locationReady') : t('edit.updateLocation')}
              </button>
            </div>

            {error && <p className="text-sm text-red-500">{error}</p>}
            {photoWarning && <p className="text-sm text-amber-600">{photoWarning}</p>}

            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-brand-500 px-4 py-3 font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
            >
              {isSaving ? t('edit.saving') : t('edit.save')}
            </button>
          </form>
        </main>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        <h1 className="text-2xl font-extrabold text-gray-900">{t('view.title')}</h1>

        {saved && <p className="mt-3 text-sm text-green-600">{t('view.savedNotice')}</p>}
        {error && <p className="mt-3 text-sm text-red-500">{error}</p>}

        {/* Hero: foto + nombre/edad/ubicación/progreso superpuestos con degradado, como
            en las tarjetas de Descubrir — mismo patrón visual en toda la app. */}
        <div className="relative mt-6 aspect-[4/3] w-full overflow-hidden rounded-2xl bg-gray-100 sm:aspect-[16/10]">
          {heroPhoto ? (
            <img src={heroPhoto.url} alt={name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <PhotoPlaceholder tone="brand" className="h-full w-full" />
          )}

          {photos.length > 1 && (
            <>
              <div className="absolute top-3 right-3 left-3 flex gap-1">
                {photos.map((photo, index) => (
                  <span
                    key={photo.id}
                    className={`h-1 flex-1 rounded-full ${index === heroIndex ? 'bg-white' : 'bg-white/40'}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setHeroIndex((current) => (current === 0 ? photos.length - 1 : current - 1))}
                className="absolute top-1/2 left-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
                aria-label={t('view.previousPhoto')}
              >
                <ChevronLeftIcon />
              </button>
              <button
                type="button"
                onClick={() => setHeroIndex((current) => (current === photos.length - 1 ? 0 : current + 1))}
                className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50"
                aria-label={t('view.nextPhoto')}
              >
                <ChevronRightIcon />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setMode('edit')}
            className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-gray-900 shadow-md hover:bg-gray-50"
          >
            <EditIcon />
            {t('view.editProfile')}
          </button>

          <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 pt-10 text-white">
            <h2 className="text-xl font-bold">
              {name}
              {age !== null ? t('view.ageSuffix', { age }) : ''}
            </h2>
            {locationLabel && <p className="text-sm text-white/85">{locationLabel}</p>}

            <div className="mt-3 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white transition-[width]"
                  style={{ width: `${completeness.percent}%` }}
                />
              </div>
              <span className="shrink-0 text-xs font-semibold text-white/90">
                {t('view.completePercent', { percent: completeness.percent })}
              </span>
            </div>
            {completeness.nextStep && <p className="mt-1 text-xs text-white/80">{completeness.nextStep}</p>}
          </div>
        </div>

        <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">
            {t('view.photosCount', { count: photos.length, total: Math.max(PHOTO_GRID_SIZE, photos.length) })}
          </p>
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {photos.map((photo) => (
              <div key={photo.id} className="group relative aspect-square overflow-hidden rounded-lg">
                <img src={photo.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => handleDeletePhoto(photo.id)}
                  className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100"
                  aria-label={t('view.deletePhoto')}
                >
                  ✕
                </button>
              </div>
            ))}
            {Array.from({ length: Math.max(0, PHOTO_GRID_SIZE - photos.length) }).map((_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="flex aspect-square items-center justify-center rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60"
                aria-label={t('view.addPhoto')}
              >
                {isUploading ? '...' : <PlusIcon />}
              </button>
            ))}
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoSelected} className="hidden" />
          </div>
        </section>

        {bio && (
          <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">{t('view.aboutMe')}</p>
            <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{bio}</p>
          </section>
        )}

        {(selectedInterests.length > 0 || customTags.length > 0) && (
          <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">{t('view.myInterests')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {selectedInterests.map((interest) => (
                <span
                  key={interest.id}
                  className="rounded-full border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
                >
                  {interest.label}
                </span>
              ))}
              {customTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
                >
                  {tag}
                </span>
              ))}
            </div>
          </section>
        )}

        {(primaryLanguage || otherLanguages.length > 0) && (
          <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">{t('view.languages')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[primaryLanguage, ...otherLanguages].filter(Boolean).map((code) => {
                const language = LANGUAGES.find((l) => l.code === code)
                return (
                  <span
                    key={code}
                    className="flex items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
                  >
                    <span aria-hidden>{language?.flag ?? '🌐'}</span>
                    {language ? t(`common:languageNames.${code}`) : code}
                  </span>
                )
              })}
            </div>
          </section>
        )}

        {intentions.length > 0 && (
          <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">{t('view.whatTheyWant')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {intentions.map((value) => {
                const option = INTENTION_OPTIONS.find((o) => o.value === value)
                return (
                  <span
                    key={value}
                    className="flex items-center gap-1 rounded-full border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
                  >
                    <span aria-hidden>{option?.icon}</span>
                    {option ? t(option.titleKey) : value}
                  </span>
                )
              })}
            </div>
          </section>
        )}
      </main>
    </AppShell>
  )
}
