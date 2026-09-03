import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AnimatePresence } from 'framer-motion'
import { AdminShell } from '../components/admin/AdminShell'
import { NpcPhotoManager } from '../components/admin/NpcPhotoManager'
import { PhotoPlaceholder } from '../components/PhotoPlaceholder'
import { SuggestWithAiModal } from '../components/admin/npcEditor/SuggestWithAiModal'
import { api } from '../lib/api'
import { COUNTRIES } from '../lib/countries'
import { calculateAge } from '../lib/age'
import { formatLocationLabel } from '../lib/location'
import type { NpcSummary } from '../types'

const MAX_PHOTOS = 3

// No participan en conversaciones reales — swipes.router.ts nunca llega a
// usar este texto, pero npcProfileSchema exige un systemPrompt no vacío de
// todos modos.
const PLACEHOLDER_SYSTEM_PROMPT = 'Perfil decorativo — no participa en conversaciones.'

interface FormState {
  name: string
  gender: 'MALE' | 'FEMALE' | 'TRANS' | 'OTHER'
  birthdate: string
  country: string
  city: string
  bio: string
}

const EMPTY_FORM: FormState = {
  name: '',
  gender: 'FEMALE',
  birthdate: '',
  country: '',
  city: '',
  bio: '',
}

interface DecorativeBotSuggestion {
  name?: string
  gender?: 'MALE' | 'FEMALE' | 'TRANS' | 'OTHER'
  birthdate?: string
  country?: string
  city?: string
  bio?: string
}

export function DecorativeBotsPage() {
  const [bots, setBots] = useState<NpcSummary[]>([])
  const [managingPhotosId, setManagingPhotosId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [photos, setPhotos] = useState<File[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [showSuggestModal, setShowSuggestModal] = useState(false)
  const [isSuggesting, setIsSuggesting] = useState(false)

  function load() {
    setIsLoading(true)
    api
      .get<NpcSummary[]>('/admin/npcs')
      .then((res) => setBots(res.data.filter((npc) => npc.matchBehavior === 'DECORATIVE_REJECT')))
      .catch(() => setError('No se pudieron cargar los bots decorativos.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  const formAge = form.birthdate ? calculateAge(form.birthdate) : null

  function handlePhotosSelected(fileList: FileList | null) {
    if (!fileList) return
    setPhotos(Array.from(fileList).slice(0, MAX_PHOTOS))
  }

  // Solo llena identidad + bio (nunca fotos) — la edad que devuelve siempre
  // viene forzada entre 18 y 40 años desde el backend, para poder elegir después
  // una foto que sí corresponda a la edad mostrada.
  async function handleSuggest(freeformNotes: string) {
    setIsSuggesting(true)
    setError(null)
    try {
      const { data } = await api.post<{ suggestion: DecorativeBotSuggestion }>('/admin/npcs/suggest-decorative', {
        ...(freeformNotes ? { freeformNotes } : {}),
        name: form.name,
        gender: form.gender,
        country: form.country,
        city: form.city,
        bio: form.bio,
      })
      setForm((f) => ({ ...f, ...data.suggestion }))
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo generar la sugerencia, intenta de nuevo.')
    } finally {
      setIsSuggesting(false)
      setShowSuggestModal(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setIsSaving(true)

    // Separado a propósito de la subida de fotos: una vez esta llamada
    // responde bien, el bot YA EXISTE. Antes, si una foto fallaba después, el
    // catch de todo el bloque decía "no se pudo crear el bot" —mentira, sí se
    // había creado— y ni siquiera se refrescaba la lista para mostrarlo.
    let createdId: string
    try {
      const { data: npc } = await api.post<{ id: string }>('/admin/npcs', {
        ...form,
        systemPrompt: PLACEHOLDER_SYSTEM_PROMPT,
        matchBehavior: 'DECORATIVE_REJECT',
      })
      createdId = npc.id
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      const issues = isAxiosError(err) ? err.response?.data?.issues : undefined
      const firstIssue = Array.isArray(issues) ? issues[0]?.message : undefined
      setError(firstIssue ?? message ?? 'No se pudo crear el bot. Revisa los campos.')
      setIsSaving(false)
      return
    }

    let photoFailures = 0
    for (const photo of photos) {
      try {
        const formData = new FormData()
        formData.append('photo', photo)
        await api.post(`/admin/npcs/${createdId}/photos`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      } catch {
        photoFailures++
      }
    }

    setForm(EMPTY_FORM)
    setPhotos([])
    load() // el bot ya existe, se ve en la lista aunque una foto haya fallado
    if (photoFailures > 0) {
      setNotice(
        `El bot se creó, pero ${photoFailures === 1 ? 'una foto no se pudo subir' : `${photoFailures} fotos no se pudieron subir`}. Bórralo y créalo de nuevo si quieres reintentar con esas fotos.`
      )
    }
    setIsSaving(false)
  }

  async function handleDelete(id: string) {
    if (!window.confirm('¿Borrar este bot decorativo?')) return
    setError(null)
    try {
      await api.delete(`/admin/npcs/${id}`)
      setBots((current) => current.filter((npc) => npc.id !== id))
    } catch {
      setError('No se pudo borrar el bot.')
    }
  }

  // Actualización optimista: antes de esto la única forma de "quitar" un bot
  // decorativo del pool era borrarlo del todo (fotos, historial, todo). Apagarlo
  // deja el registro intacto y solo deja de aparecer en discovery mientras dure.
  async function handleToggleActive(id: string, nextActive: boolean) {
    setError(null)
    setBots((current) => current.map((npc) => (npc.id === id ? { ...npc, active: nextActive } : npc)))
    try {
      await api.patch(`/admin/npcs/${id}/active`, { active: nextActive })
    } catch {
      setBots((current) => current.map((npc) => (npc.id === id ? { ...npc, active: !nextActive } : npc)))
      setError('No se pudo cambiar el estado del bot.')
    }
  }

  return (
    <AdminShell>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold text-brand-600">🎭 Bots decorativos</h1>
        <p className="mt-1 text-sm text-gray-500">
          Solo bio y fotos, sin personalidad — aparecen en Descubrir/Explorar como cualquier perfil, pero
          nunca hacen match de verdad.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-gray-800">Nuevo bot decorativo</h2>
            <button
              type="button"
              onClick={() => setShowSuggestModal(true)}
              className="shrink-0 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
            >
              ✨ Sugerir con IA
            </button>
          </div>
          {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-gray-700">Nombre</span>
              <input
                required
                maxLength={60}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">Fecha de nacimiento</span>
              <input
                required
                type="date"
                value={form.birthdate}
                onChange={(e) => setForm((f) => ({ ...f, birthdate: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
              {formAge !== null && (
                <p className="mt-1 text-xs font-medium text-brand-600">
                  {formAge} años — elige una foto que corresponda a esa edad.
                </p>
              )}
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">Género</span>
              <select
                value={form.gender}
                onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value as FormState['gender'] }))}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              >
                <option value="FEMALE">Femenino</option>
                <option value="MALE">Masculino</option>
                <option value="TRANS">Trans</option>
                <option value="OTHER">Otro</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">País</span>
              <select
                required
                value={form.country}
                onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              >
                <option value="" disabled>
                  Selecciona un país...
                </option>
                {COUNTRIES.map((country) => (
                  <option key={country.code} value={country.name}>
                    {country.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">Ciudad</span>
              <input
                required
                maxLength={100}
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-gray-700">Fotos (hasta 3)</span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                onChange={(e) => handlePhotosSelected(e.target.files)}
                className="mt-1 w-full text-sm"
              />
              {photos.length > 0 && <p className="mt-1 text-xs text-gray-400">{photos.length} foto(s) seleccionadas</p>}
            </label>
            <label className="col-span-full block text-sm">
              <span className="font-medium text-gray-700">Bio (la de inicio de crear cuenta)</span>
              <textarea
                maxLength={500}
                rows={2}
                value={form.bio}
                onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {isSaving ? 'Creando...' : 'Crear bot'}
          </button>
        </form>

        {notice && (
          <div className="mt-4 flex items-start justify-between gap-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p>⚠️ {notice}</p>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="shrink-0 text-amber-700 hover:text-amber-900"
              aria-label="Descartar"
            >
              ✕
            </button>
          </div>
        )}

        <div className="mt-6">
          <h2 className="font-semibold text-gray-800">Pool actual ({bots.length})</h2>
          {isLoading && <p className="mt-3 text-gray-500">Cargando...</p>}
          {!isLoading && bots.length === 0 && <p className="mt-3 text-gray-500">No hay bots decorativos todavía.</p>}

          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {bots.map((bot) => {
              const age = bot.birthdate ? calculateAge(bot.birthdate) : null
              const locationLabel = formatLocationLabel(bot.country, bot.city)
              return (
                <div key={bot.id} className="group relative overflow-hidden rounded-xl bg-white shadow-sm">
                  <div className={`relative aspect-[3/4] w-full ${bot.active ? '' : 'opacity-50 grayscale'}`}>
                    {bot.photoUrl ? (
                      <img src={bot.photoUrl} alt={bot.name ?? ''} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    ) : (
                      <>
                        <PhotoPlaceholder tone="slate" className="h-full w-full" />
                        <span className="absolute inset-x-0 bottom-12 text-center text-xs font-semibold text-white/90">
                          Sin foto
                        </span>
                      </>
                    )}
                    <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-white">
                      <p className="truncate text-sm font-bold">
                        {bot.name}
                        {age !== null && `, ${age}`}
                      </p>
                      {locationLabel && <p className="truncate text-xs text-white/80">{locationLabel}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(bot.id)}
                      className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-600"
                      aria-label="Borrar bot"
                      title="Borrar bot"
                    >
                      ✕
                    </button>
                    <button
                      type="button"
                      onClick={() => setManagingPhotosId(managingPhotosId === bot.id ? null : bot.id)}
                      className="absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/70"
                      aria-label="Gestionar fotos"
                      title="Gestionar fotos"
                    >
                      🖼️
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(bot.id, !bot.active)}
                    className={`w-full px-2 py-1.5 text-xs font-semibold transition-colors ${
                      bot.active
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                    }`}
                    title={bot.active ? 'Desactivar bot' : 'Activar bot'}
                  >
                    {bot.active ? '● Activo' : '○ Inactivo'}
                  </button>
                </div>
              )
            })}
          </div>

          {/* Antes solo se podía subir fotos al crear el bot, y borrar una
              sola implicaba borrar el bot entero y volver a crearlo. */}
          {managingPhotosId && (
            <div className="mt-4 rounded-xl bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-800">
                  Fotos de {bots.find((b) => b.id === managingPhotosId)?.name ?? 'este bot'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setManagingPhotosId(null)
                    // La foto principal (la que se ve en la tarjeta) puede
                    // haber cambiado al borrar o subir — se refresca la
                    // lista al cerrar en vez de en cada acción individual.
                    load()
                  }}
                  className="text-xs font-semibold text-gray-400 hover:text-gray-600"
                >
                  Cerrar
                </button>
              </div>
              <div className="mt-3">
                <NpcPhotoManager npcId={managingPhotosId} />
              </div>
            </div>
          )}
        </div>
      </main>

      <AnimatePresence>
        {showSuggestModal && (
          <SuggestWithAiModal
            isSubmitting={isSuggesting}
            onCancel={() => setShowSuggestModal(false)}
            onSubmit={handleSuggest}
          />
        )}
      </AnimatePresence>
    </AdminShell>
  )
}
