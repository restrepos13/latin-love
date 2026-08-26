import { NPC_ARCHETYPE_PRESETS } from '../npcArchetypes'
import { Field, Section, inputClass, type TabProps } from './shared'

export function PersonalityTab({ draft, update }: TabProps) {
  function applyPreset(index: number) {
    const preset = NPC_ARCHETYPE_PRESETS[index]
    update('archetype', preset.label)
    update('personality', preset.personality)
    update('backstory', preset.backstory)
    update('motivation', preset.motivation)
  }

  return (
    <Section
      title="Personalidad e historia"
      hint="Esto es lo que le da vida al personaje — se usa para armar cómo habla y qué recuerda de sí mismo. No lo ve el usuario directamente."
    >
      <div>
        <div className="flex flex-wrap gap-2">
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
      </div>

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
    </Section>
  )
}
