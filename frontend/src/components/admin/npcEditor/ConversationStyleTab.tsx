import type { ConversationStyle } from '../../../types'
import { Field, LevelSelect, Section, inputClass, type TabProps } from './shared'

const LEVEL_FIELDS: { key: keyof Omit<ConversationStyle, 'replyLength'>; label: string; hint: string }[] = [
  { key: 'questionFrequency', label: 'Frecuencia de preguntas', hint: '¿Qué tan seguido pregunta cosas sobre el otro?' },
  { key: 'emojiUsage', label: 'Uso de emojis', hint: '' },
  { key: 'formality', label: 'Nivel de formalidad', hint: '0 = muy relajado, 5 = muy formal' },
  { key: 'sarcasm', label: 'Nivel de sarcasmo', hint: '' },
  { key: 'spontaneity', label: 'Nivel de espontaneidad', hint: '' },
  { key: 'energy', label: 'Energía conversacional', hint: '' },
  { key: 'regionalSlang', label: 'Uso de modismos regionales', hint: '' },
  { key: 'abbreviations', label: 'Uso de abreviaciones', hint: 'ej: "xq", "tmb", "finde"' },
  { key: 'jokeFrequency', label: 'Frecuencia de bromas', hint: '' },
  { key: 'topicInitiative', label: 'Iniciativa para nuevos temas', hint: '¿Propone temas o solo responde?' },
]

export function ConversationStyleTab({ draft, update }: TabProps) {
  function updateStyle<K extends keyof ConversationStyle>(key: K, value: ConversationStyle[K]) {
    update('conversationStyle', { ...draft.conversationStyle, [key]: value })
  }

  return (
    <Section
      title="Estilo de conversación"
      hint="La personalidad y la forma de hablar son cosas distintas — dos personajes pueden ser igual de amigables y aun así expresarse totalmente diferente. Esto define cómo habla, no qué piensa."
    >
      <Field label="Longitud promedio de respuesta">
        <select
          value={draft.conversationStyle.replyLength}
          onChange={(event) => updateStyle('replyLength', event.target.value as ConversationStyle['replyLength'])}
          className={inputClass}
        >
          <option value="short">Corta</option>
          <option value="medium">Media</option>
          <option value="long">Larga</option>
        </select>
      </Field>

      <div className="grid grid-cols-2 gap-4">
        {LEVEL_FIELDS.map((field) => (
          <Field key={field.key} label={field.label} hint={field.hint || undefined}>
            <LevelSelect value={draft.conversationStyle[field.key]} onChange={(value) => updateStyle(field.key, value)} />
          </Field>
        ))}
      </div>
    </Section>
  )
}
