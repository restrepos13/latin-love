import { useState } from 'react'
import { TagListEditor } from '../TagListEditor'
import { MUTABLE_TRAIT_SUGGESTIONS, IMMUTABLE_TRAIT_SUGGESTIONS } from '../npcSuggestionPools'
import { pickRandom } from '../../../lib/pickRandom'
import { composeNpcSystemPrompt } from '../../../lib/composeNpcSystemPrompt'
import { Field, Section, inputClass, type TabProps } from './shared'

const REPLY_DELAY_PRESETS = [
  { label: 'Muy rápido (5-20s)', minMs: 5_000, maxMs: 20_000 },
  { label: 'Rápido (15-45s)', minMs: 15_000, maxMs: 45_000 },
  { label: 'Normal (30s-3min)', minMs: 30_000, maxMs: 180_000 },
  { label: 'Ocupada (2-15min)', minMs: 120_000, maxMs: 900_000 },
]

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

      <Section
        title="Latencia de respuesta"
        hint="No es un valor fijo: cada mensaje real elige un tiempo distinto al azar dentro de este rango, y el cronotipo (pestaña 'Vida y metas') lo ajusta según la hora del día — más rápido en su ventana activa, más lento fuera de ella."
      >
        <div className="flex flex-wrap gap-2">
          {REPLY_DELAY_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                update('replyDelayMinMs', preset.minMs)
                update('replyDelayMaxMs', preset.maxMs)
              }}
              className="rounded-full border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-600 hover:border-brand-400 hover:text-brand-600"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <Field label="Responde en al menos (segundos)">
            <input
              type="number"
              min={0}
              value={Math.round(draft.replyDelayMinMs / 1000)}
              onChange={(event) => {
                const minMs = Math.max(0, Number(event.target.value)) * 1000
                update('replyDelayMinMs', minMs)
                // El rango debe seguir teniendo sentido aunque el dev mueva
                // los campos en cualquier orden — nunca dejar min > max.
                if (minMs > draft.replyDelayMaxMs) update('replyDelayMaxMs', minMs)
              }}
              className={inputClass}
            />
          </Field>
          <Field label="Responde en máximo (segundos)">
            <input
              type="number"
              min={0}
              value={Math.round(draft.replyDelayMaxMs / 1000)}
              onChange={(event) => {
                const maxMs = Math.max(0, Number(event.target.value)) * 1000
                update('replyDelayMaxMs', maxMs)
                if (maxMs < draft.replyDelayMinMs) update('replyDelayMinMs', maxMs)
              }}
              className={inputClass}
            />
          </Field>
        </div>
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

      <Section
        title="Número de contacto"
        hint="El personaje lo entrega cuando ya confía en la persona. La confianza se calcula por separado con cada una, así que darlo a alguien no se lo abre al resto."
      >
        <Field label="Número que entrega">
          <input
            value={draft.contactPhone}
            onChange={(event) => update('contactPhone', event.target.value)}
            placeholder="+57 300 123 4567"
            className={`${inputClass} mt-1`}
          />
          <p className="mt-1 text-xs text-gray-400">
            Déjalo vacío si este personaje no debe dar ninguno. Es el único número que podrá
            escribir: cualquier otro se le sigue bloqueando como a todo el mundo.
          </p>
        </Field>

        <Field label={`Confianza mínima para darlo: ${draft.phoneTrustThreshold}%`}>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={draft.phoneTrustThreshold}
            onChange={(event) => update('phoneTrustThreshold', Number(event.target.value))}
            className="mt-2 w-full"
          />
          <div className="flex justify-between text-xs text-gray-400">
            <span>Lo da pronto</span>
            <span>Hay que ganárselo</span>
          </div>
          <p className="mt-1 text-xs text-gray-400">
            La confianza sube con conversación sostenida y reciprocidad, y baja con insistencia o
            presión. Si aún no llega al umbral y se lo piden, esquiva el tema con naturalidad.
          </p>
        </Field>

        <Field label="Código de personaje en Sara">
          <input
            value={draft.saraCharacterCode}
            onChange={(event) => update('saraCharacterCode', event.target.value)}
            placeholder="47218306"
            maxLength={8}
            className={`${inputClass} mt-1`}
          />
          <p className="mt-1 text-xs text-gray-400">
            Los 8 dígitos que el equipo de Sara le asigna a este personaje. Sin esto, el traspaso
            de conversación de este personaje (cuando comparte su número) nunca puede entregarse.
          </p>
        </Field>
      </Section>
    </div>
  )
}
