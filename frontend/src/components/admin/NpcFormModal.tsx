import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { api } from '../../lib/api'
import { InterestPicker } from '../InterestPicker'
import { composeNpcSystemPrompt } from '../../lib/composeNpcSystemPrompt'
import { NPC_ARCHETYPE_PRESETS } from './npcArchetypes'
import type { NpcDetail, NpcDraft } from '../../types'

const EMPTY_DRAFT: NpcDraft = {
  name: '',
  birthdate: '',
  gender: 'FEMALE',
  bio: '',
  country: '',
  city: '',
  interestIds: [],
  customTags: [],
  archetype: '',
  personality: '',
  backstory: '',
  motivation: '',
  secrets: '',
  systemPrompt: '',
  replyDelayMinMs: 2000,
  replyDelayMaxMs: 6000,
  active: true,
}

interface NpcFormModalProps {
  npc: NpcDetail | null
  onClose: () => void
  onSaved: (npc: NpcDetail) => void
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-gray-700">{label}</span>
      {hint && <span className="mt-0.5 block text-xs text-gray-400">{hint}</span>}
      <div className="mt-1">{children}</div>
    </label>
  )
}

const inputClass =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none'

export function NpcFormModal({ npc, onClose, onSaved }: NpcFormModalProps) {
  const isEdit = Boolean(npc)
  const [draft, setDraft] = useState<NpcDraft>(
    npc
      ? {
          name: npc.name,
          birthdate: npc.birthdate.slice(0, 10),
          gender: npc.gender,
          bio: npc.bio,
          country: npc.country,
          city: npc.city,
          interestIds: npc.interestIds,
          customTags: npc.customTags,
          archetype: npc.archetype,
          personality: npc.personality,
          backstory: npc.backstory,
          motivation: npc.motivation,
          secrets: npc.secrets,
          systemPrompt: npc.systemPrompt,
          replyDelayMinMs: npc.replyDelayMinMs,
          replyDelayMaxMs: npc.replyDelayMaxMs,
          active: npc.active,
        }
      : EMPTY_DRAFT
  )
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  function update<K extends keyof NpcDraft>(key: K, value: NpcDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function applyPreset(presetIndex: number) {
    const preset = NPC_ARCHETYPE_PRESETS[presetIndex]
    setDraft((current) => ({
      ...current,
      archetype: preset.label,
      personality: preset.personality,
      backstory: preset.backstory,
      motivation: preset.motivation,
    }))
  }

  function generatePrompt() {
    update('systemPrompt', composeNpcSystemPrompt(draft))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSaving(true)
    try {
      const { data } = isEdit
        ? await api.put<NpcDetail>(`/admin/npcs/${npc!.id}`, draft)
        : await api.post<NpcDetail>('/admin/npcs', draft)
      onSaved(data)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      const issue = isAxiosError(err) ? err.response?.data?.issues?.[0]?.message : undefined
      setError(issue ?? message ?? 'No se pudo guardar el personaje.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 py-8">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between rounded-t-2xl border-b border-gray-100 bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              {isEdit ? `Editar a ${npc!.name}` : 'Crear nuevo personaje'}
            </h2>
            <p className="text-xs text-gray-400">
              {isEdit ? npc!.email : 'El correo se genera automáticamente al guardar.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-6 px-6 py-5">
          <section>
            <h3 className="text-xs font-bold tracking-wide text-brand-600 uppercase">Identidad</h3>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <Field label="Nombre">
                <input
                  required
                  value={draft.name}
                  onChange={(event) => update('name', event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Fecha de nacimiento">
                <input
                  type="date"
                  required
                  value={draft.birthdate}
                  onChange={(event) => update('birthdate', event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Género">
                <select
                  value={draft.gender}
                  onChange={(event) => update('gender', event.target.value as NpcDraft['gender'])}
                  className={inputClass}
                >
                  <option value="FEMALE">Femenino</option>
                  <option value="MALE">Masculino</option>
                  <option value="OTHER">Otro</option>
                </select>
              </Field>
              <Field label="Estado">
                <select
                  value={draft.active ? 'active' : 'inactive'}
                  onChange={(event) => update('active', event.target.value === 'active')}
                  className={inputClass}
                >
                  <option value="active">Activo — visible en discovery y responde</option>
                  <option value="inactive">Inactivo — pausado, no aparece ni responde</option>
                </select>
              </Field>
              <Field label="País">
                <input
                  value={draft.country}
                  onChange={(event) => update('country', event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Ciudad">
                <input
                  value={draft.city}
                  onChange={(event) => update('city', event.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Bio (la que ve cualquier usuario en su perfil)">
              <textarea
                rows={2}
                value={draft.bio}
                onChange={(event) => update('bio', event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Intereses">
              <InterestPicker
                interestIds={draft.interestIds}
                customTags={draft.customTags}
                onChange={(interestIds, customTags) => setDraft((c) => ({ ...c, interestIds, customTags }))}
              />
            </Field>
          </section>

          <section>
            <h3 className="text-xs font-bold tracking-wide text-brand-600 uppercase">
              Personalidad e historia
            </h3>
            <p className="mt-1 text-xs text-gray-400">
              Esto es lo que le da vida al personaje — se usa para armar cómo habla y qué recuerda de sí
              mismo. No lo ve el usuario directamente.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {NPC_ARCHETYPE_PRESETS.map((preset, index) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(index)}
                  className="rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-600 hover:border-brand-400 hover:text-brand-600"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-gray-400">
              Un clic llena arquetipo, personalidad, historia y motivación como punto de partida — puedes
              editar todo después.
            </p>

            <div className="mt-3 flex flex-col gap-4">
              <Field label="Arquetipo" hint="Una etiqueta corta para identificar el tipo de personaje.">
                <input
                  value={draft.archetype}
                  onChange={(event) => update('archetype', event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Personalidad" hint="Rasgos, tono, muletillas — cómo habla y se comporta.">
                <textarea
                  rows={2}
                  value={draft.personality}
                  onChange={(event) => update('personality', event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Historia" hint="De dónde viene, a qué se dedica, su día a día.">
                <textarea
                  rows={2}
                  value={draft.backstory}
                  onChange={(event) => update('backstory', event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Motivación en la app" hint="Por qué está buscando pareja aquí.">
                <textarea
                  rows={2}
                  value={draft.motivation}
                  onChange={(event) => update('motivation', event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Algo que no comparte fácilmente"
                hint="Solo lo menciona si la conversación gana suficiente confianza. Nunca es visible para el usuario."
              >
                <textarea
                  rows={2}
                  value={draft.secrets}
                  onChange={(event) => update('secrets', event.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          </section>

          <section>
            <h3 className="text-xs font-bold tracking-wide text-brand-600 uppercase">Comportamiento</h3>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <Field label="Responde en al menos (segundos)">
                <input
                  type="number"
                  min={0}
                  value={Math.round(draft.replyDelayMinMs / 1000)}
                  onChange={(event) => update('replyDelayMinMs', Number(event.target.value) * 1000)}
                  className={inputClass}
                />
              </Field>
              <Field label="Responde en máximo (segundos)">
                <input
                  type="number"
                  min={0}
                  value={Math.round(draft.replyDelayMaxMs / 1000)}
                  onChange={(event) => update('replyDelayMaxMs', Number(event.target.value) * 1000)}
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-700">System prompt</span>
              <button
                type="button"
                onClick={generatePrompt}
                className="text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                Componer desde estos datos
              </button>
            </div>
            <textarea
              required
              rows={5}
              value={draft.systemPrompt}
              onChange={(event) => update('systemPrompt', event.target.value)}
              className={`${inputClass} mt-1 font-mono text-xs`}
            />
            <p className="mt-1 text-xs text-gray-400">
              Esto es lo que efectivamente guía las respuestas del personaje. El botón de arriba arma un
              borrador con los campos de personalidad, pero puedes editarlo libremente.
            </p>
          </section>

          {error && <p className="text-sm text-red-500">{error}</p>}

          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-500 hover:bg-gray-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSaving ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear personaje'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
