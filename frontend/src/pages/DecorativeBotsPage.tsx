import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Navbar } from '../components/Navbar'
import { api } from '../lib/api'
import { COUNTRIES } from '../lib/countries'
import type { NpcSummary } from '../types'

const MAX_PHOTOS = 3

// No participan en conversaciones reales — swipes.router.ts nunca llega a
// usar este texto, pero npcProfileSchema exige un systemPrompt no vacío de
// todos modos.
const PLACEHOLDER_SYSTEM_PROMPT = 'Perfil decorativo — no participa en conversaciones.'

interface FormState {
  name: string
  gender: 'MALE' | 'FEMALE' | 'OTHER'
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

export function DecorativeBotsPage() {
  const [bots, setBots] = useState<NpcSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [photos, setPhotos] = useState<File[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function load() {
    setIsLoading(true)
    api
      .get<NpcSummary[]>('/admin/npcs')
      .then((res) => setBots(res.data.filter((npc) => npc.matchBehavior === 'DECORATIVE_REJECT')))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  function handlePhotosSelected(fileList: FileList | null) {
    if (!fileList) return
    setPhotos(Array.from(fileList).slice(0, MAX_PHOTOS))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setIsSaving(true)
    try {
      const { data: npc } = await api.post('/admin/npcs', {
        ...form,
        systemPrompt: PLACEHOLDER_SYSTEM_PROMPT,
        matchBehavior: 'DECORATIVE_REJECT',
      })

      for (const photo of photos) {
        const formData = new FormData()
        formData.append('photo', photo)
        await api.post(`/admin/npcs/${npc.id}/photos`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      }

      setForm(EMPTY_FORM)
      setPhotos([])
      load()
    } catch {
      setError('No se pudo crear el bot. Revisa los campos (el país debe ser uno reconocido).')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('¿Borrar este bot decorativo?')) return
    await api.delete(`/admin/npcs/${id}`)
    setBots((current) => current.filter((npc) => npc.id !== id))
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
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
          <h2 className="font-semibold text-gray-800">Nuevo bot decorativo</h2>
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

        <div className="mt-6 space-y-3">
          <h2 className="font-semibold text-gray-800">Pool actual ({bots.length})</h2>
          {isLoading && <p className="text-gray-500">Cargando...</p>}
          {!isLoading && bots.length === 0 && <p className="text-gray-500">No hay bots decorativos todavía.</p>}
          {bots.map((bot) => (
            <div key={bot.id} className="flex items-center justify-between rounded-xl bg-white p-4 shadow-sm">
              <p className="font-semibold text-gray-900">{bot.name}</p>
              <button
                type="button"
                onClick={() => handleDelete(bot.id)}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                Borrar
              </button>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
