import { useState } from 'react'
import { TagListEditor } from '../TagListEditor'
import { MUTABLE_TRAIT_SUGGESTIONS, IMMUTABLE_TRAIT_SUGGESTIONS } from '../npcSuggestionPools'
import { pickRandom } from '../../../lib/pickRandom'
import { composeNpcSystemPrompt } from '../../../lib/composeNpcSystemPrompt'
import { Field, Section, inputClass, type TabProps } from './shared'

export function BehaviorTab({ draft, update }: TabProps) {
  const [mutableSuggestions] = useState(() => pickRandom(MUTABLE_TRAIT_SUGGESTIONS, 6))
  const [immutableSuggestions] = useState(() => pickRandom(IMMUTABLE_TRAIT_SUGGESTIONS, 6))

  return (
    <div>
      <Section
        title="Evolución controlada"
        hint="Define qué puede cambiar con el tiempo y qué debe mantenerse fijo — evita transformaciones incoherentes del personaje."
      >
        <Field label="Lo que puede cambiar">
          <TagListEditor
            value={draft.mutableTraits}
            onChange={(next) => update('mutableTraits', next)}
            suggestions={mutableSuggestions}
            maxTags={10}
            placeholder="Escribe y presiona Enter..."
          />
        </Field>
        <Field label="Lo que NO puede cambiar">
          <TagListEditor
            value={draft.immutableTraits}
            onChange={(next) => update('immutableTraits', next)}
            suggestions={immutableSuggestions}
            maxTags={10}
            placeholder="Escribe y presiona Enter..."
          />
        </Field>
      </Section>

      <Section title="Latencia de respuesta">
        <div className="grid grid-cols-2 gap-4">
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
        <p className="text-xs text-gray-400">
          El cronotipo (pestaña "Vida y metas") ajusta este rango según la hora del día — más rápido en su
          ventana activa, más lento fuera de ella.
        </p>
      </Section>

      <Section title="System prompt">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-700">Texto que guía sus respuestas</span>
            <button
              type="button"
              onClick={() => update('systemPrompt', composeNpcSystemPrompt(draft))}
              className="text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Componer desde estos datos
            </button>
          </div>
          <textarea
            required
            rows={8}
            value={draft.systemPrompt}
            onChange={(event) => update('systemPrompt', event.target.value)}
            className={`${inputClass} mt-1 font-mono text-xs`}
          />
          <p className="mt-1 text-xs text-gray-400">
            Esto es lo que efectivamente guía las respuestas del personaje. El botón de arriba arma un
            borrador con todo lo llenado en las demás pestañas, pero puedes editarlo libremente.
          </p>
        </div>
      </Section>
    </div>
  )
}
