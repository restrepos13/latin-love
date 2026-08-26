import { useState } from 'react'
import type { Appearance } from '../../../types'
import {
  SOCIAL_CIRCLE_TYPE_SUGGESTIONS,
  DEFINING_EVENT_TITLE_SUGGESTIONS,
} from '../npcSuggestionPools'
import { pickRandom } from '../../../lib/pickRandom'
import { Field, Section, inputClass, type TabProps } from './shared'

const MAX_SOCIAL_CIRCLE = 15
const MAX_DEFINING_EVENTS = 15

const APPEARANCE_FIELDS: { key: keyof Appearance; label: string; placeholder: string }[] = [
  { key: 'hair', label: 'Cabello', placeholder: 'Ej: Rizado, castaño oscuro' },
  { key: 'height', label: 'Altura', placeholder: 'Ej: 1.65m' },
  { key: 'style', label: 'Estilo de vestir', placeholder: 'Ej: Casual deportivo' },
  { key: 'tattoos', label: 'Tatuajes', placeholder: 'Ej: Ninguno / Una luna en la muñeca' },
  { key: 'piercings', label: 'Piercings', placeholder: 'Ej: Ninguno / Aretes en la nariz' },
  { key: 'distinctiveFeatures', label: 'Rasgos distintivos', placeholder: 'Ej: Pecas, hoyuelos' },
  { key: 'accessories', label: 'Accesorios habituales', placeholder: 'Ej: Siempre trae una cámara' },
]

export function AppearanceRelationsTab({ draft, update }: TabProps) {
  const [socialTypeSuggestions] = useState(() => pickRandom(SOCIAL_CIRCLE_TYPE_SUGGESTIONS, 6))
  const [eventTitleSuggestions] = useState(() => pickRandom(DEFINING_EVENT_TITLE_SUGGESTIONS, 6))

  const [socialType, setSocialType] = useState('')
  const [socialName, setSocialName] = useState('')
  const [socialDescription, setSocialDescription] = useState('')

  const [eventTitle, setEventTitle] = useState('')
  const [eventDescription, setEventDescription] = useState('')

  function updateAppearance<K extends keyof Appearance>(key: K, value: Appearance[K]) {
    update('appearance', { ...draft.appearance, [key]: value })
  }

  function addSocialCircleEntry() {
    const type = socialType.trim()
    const name = socialName.trim()
    if (!type || !name || draft.socialCircle.length >= MAX_SOCIAL_CIRCLE) return
    update('socialCircle', [...draft.socialCircle, { type, name, description: socialDescription.trim() }])
    setSocialType('')
    setSocialName('')
    setSocialDescription('')
  }

  function removeSocialCircleEntry(index: number) {
    update('socialCircle', draft.socialCircle.filter((_, i) => i !== index))
  }

  function addDefiningEvent() {
    const title = eventTitle.trim()
    if (!title || draft.definingEvents.length >= MAX_DEFINING_EVENTS) return
    update('definingEvents', [...draft.definingEvents, { title, description: eventDescription.trim() }])
    setEventTitle('')
    setEventDescription('')
  }

  function removeDefiningEvent(index: number) {
    update('definingEvents', draft.definingEvents.filter((_, i) => i !== index))
  }

  return (
    <div>
      <Section title="Apariencia narrativa" hint="Debe permanecer consistente cada vez que el personaje se describa a sí mismo.">
        <div className="grid grid-cols-2 gap-4">
          {APPEARANCE_FIELDS.map((field) => (
            <Field key={field.key} label={field.label}>
              <input
                value={draft.appearance[field.key]}
                onChange={(event) => updateAppearance(field.key, event.target.value)}
                placeholder={field.placeholder}
                className={inputClass}
              />
            </Field>
          ))}
        </div>
      </Section>

      <Section
        title="Red social inicial"
        hint="Relaciones previas del personaje, para que sea consistente al mencionarlas — no son cuentas reales de otros NPCs del sistema."
      >
        <div className="flex flex-col gap-2">
          {draft.socialCircle.map((entry, index) => (
            <div key={`${entry.name}-${index}`} className="flex items-start justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <span>
                <span className="font-semibold text-gray-800">
                  {entry.name} ({entry.type})
                </span>
                {entry.description && <span className="text-gray-600"> — {entry.description}</span>}
              </span>
              <button
                type="button"
                onClick={() => removeSocialCircleEntry(index)}
                className="shrink-0 text-gray-400 hover:text-gray-600"
                aria-label={`Quitar ${entry.name}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        {draft.socialCircle.length < MAX_SOCIAL_CIRCLE && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              value={socialType}
              onChange={(event) => setSocialType(event.target.value)}
              placeholder="Tipo (ej: Mejor amiga)"
              className={inputClass}
            />
            <input
              value={socialName}
              onChange={(event) => setSocialName(event.target.value)}
              placeholder="Nombre"
              className={inputClass}
            />
            <div className="flex gap-2">
              <input
                value={socialDescription}
                onChange={(event) => setSocialDescription(event.target.value)}
                placeholder="Descripción breve"
                className={inputClass}
              />
              <button
                type="button"
                onClick={addSocialCircleEntry}
                className="shrink-0 rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200"
              >
                +
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {socialTypeSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setSocialType(suggestion)}
              className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:border-brand-400 hover:text-brand-600"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </Section>

      <Section
        title="Evento definitorio"
        hint="Uno o varios eventos que expliquen gran parte de quién es hoy — influyen en personalidad, motivaciones, miedos y objetivos."
      >
        <div className="flex flex-col gap-2">
          {draft.definingEvents.map((event, index) => (
            <div key={`${event.title}-${index}`} className="flex items-start justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <span>
                <span className="font-semibold text-gray-800">{event.title}</span>
                {event.description && <span className="text-gray-600"> — {event.description}</span>}
              </span>
              <button
                type="button"
                onClick={() => removeDefiningEvent(index)}
                className="shrink-0 text-gray-400 hover:text-gray-600"
                aria-label={`Quitar ${event.title}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        {draft.definingEvents.length < MAX_DEFINING_EVENTS && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={eventTitle}
              onChange={(event) => setEventTitle(event.target.value)}
              placeholder="Título (ej: Vivió en otro país)"
              className={inputClass}
            />
            <input
              value={eventDescription}
              onChange={(event) => setEventDescription(event.target.value)}
              placeholder="Descripción"
              className={inputClass}
            />
            <button
              type="button"
              onClick={addDefiningEvent}
              className="shrink-0 rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200"
            >
              Agregar
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {eventTitleSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setEventTitle(suggestion)}
              className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:border-brand-400 hover:text-brand-600"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </Section>
    </div>
  )
}
