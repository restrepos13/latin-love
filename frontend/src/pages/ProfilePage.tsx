import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { AppShell } from '../components/AppShell'
import { InterestPicker } from '../components/InterestPicker'
import { api } from '../lib/api'
import { LANGUAGES } from '../lib/languages'
import type { Gender, Intention, Photo, Profile, ProfileUpdateInput } from '../types'

const GENDER_OPTIONS: Gender[] = ['MALE', 'FEMALE', 'OTHER']

const INTENTION_OPTIONS: { value: Intention; label: string }[] = [
  { value: 'RELATIONSHIP', label: 'Una relación' },
  { value: 'CASUAL', label: 'Conocer a alguien especial' },
  { value: 'INTERCULTURAL', label: 'Una conexión intercultural' },
  { value: 'NEW_EXPERIENCES', label: 'Nuevas experiencias' },
]

export function ProfilePage() {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [name, setName] = useState('')
  const [birthdate, setBirthdate] = useState('')
  const [gender, setGender] = useState<Gender>('OTHER')
  const [bio, setBio] = useState('')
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
  const [isUploading, setIsUploading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    api
      .get<Profile>('/profile/me')
      .then((res) => {
        const profile = res.data
        setName(profile.name)
        setBirthdate(profile.birthdate?.slice(0, 10) ?? '')
        setGender(profile.gender)
        setBio(profile.bio ?? '')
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
      .catch(() => setError('No se pudo cargar tu perfil.'))
      .finally(() => setIsLoading(false))
  }, [])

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
      setError('Tu navegador no soporta geolocalización.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setLocation({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => setError('No se pudo obtener tu ubicación (puedes continuar sin ella).'),
    )
  }

  async function handlePhotoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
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
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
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
    setSaved(false)

    setIsSaving(true)
    try {
      const payload: ProfileUpdateInput = {
        name,
        birthdate,
        gender,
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
    } catch {
      setError('No se pudo guardar tu perfil.')
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <AppShell>
        <p className="p-6 text-gray-500">Cargando perfil...</p>
      </AppShell>
    )
  }

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
        <h1 className="text-2xl font-extrabold text-brand-600">Tu perfil</h1>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-5">
          <div>
            <label className="block text-sm font-medium text-gray-700">Fotos</label>
            <div className="mt-2 flex flex-wrap gap-3">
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
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="flex h-24 w-24 items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-sm text-gray-400 hover:border-brand-400"
              >
                {isUploading ? '...' : '+ Foto'}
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
            <label className="block text-sm font-medium text-gray-700">Nombre</label>
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Fecha de nacimiento</label>
            <input
              required
              type="date"
              value={birthdate}
              onChange={(event) => setBirthdate(event.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Género</label>
            <select
              value={gender}
              onChange={(event) => setGender(event.target.value as Gender)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
            >
              {GENDER_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Bio</label>
            <textarea
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
            />
          </div>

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

          <div>
            <label className="block text-sm font-medium text-gray-700">Me interesan</label>
            <div className="mt-1 flex gap-3">
              {GENDER_OPTIONS.map((option) => (
                <label key={option} className="flex items-center gap-1 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={preferredGenders.includes(option)}
                    onChange={() => togglePreferredGender(option)}
                  />
                  {option}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Qué buscas</label>
            <div className="mt-1 flex flex-wrap gap-3">
              {INTENTION_OPTIONS.map((option) => (
                <label key={option.value} className="flex items-center gap-1 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={intentions.includes(option.value)}
                    onChange={() => toggleIntention(option.value)}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Idioma principal</label>
            <select
              value={primaryLanguage}
              onChange={(event) => {
                const code = event.target.value
                setPrimaryLanguage(code)
                setOtherLanguages((current) => current.filter((item) => item !== code))
              }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-brand-500 focus:outline-none"
            >
              <option value="">Sin especificar</option>
              {LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Otros idiomas</label>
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

          <div>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              className="text-sm font-semibold text-brand-600"
            >
              {location ? 'Ubicación lista ✓' : 'Actualizar mi ubicación'}
            </button>
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}
          {saved && <p className="text-sm text-green-600">Perfil guardado.</p>}

          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-brand-500 px-4 py-3 font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
          >
            {isSaving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </form>
      </main>
    </AppShell>
  )
}
