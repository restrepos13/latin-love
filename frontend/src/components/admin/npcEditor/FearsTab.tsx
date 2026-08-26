import { useState } from 'react'
import { TagListEditor } from '../TagListEditor'
import { FEAR_SUGGESTIONS, INSECURITY_SUGGESTIONS } from '../npcSuggestionPools'
import { pickRandom } from '../../../lib/pickRandom'
import { Section, type TabProps } from './shared'

export function FearsTab({ draft, update }: TabProps) {
  const [fearSuggestions] = useState(() => pickRandom(FEAR_SUGGESTIONS, 6))
  const [insecuritySuggestions] = useState(() => pickRandom(INSECURITY_SUGGESTIONS, 5))

  return (
    <div>
      <Section
        title="Miedos"
        hint="Deben influir en respuestas, comportamiento y nivel de apertura del personaje — no son solo un dato decorativo."
      >
        <TagListEditor
          value={draft.fears}
          onChange={(next) => update('fears', next)}
          suggestions={fearSuggestions}
          maxTags={8}
          placeholder="Escribe un miedo y presiona Enter..."
        />
      </Section>

      <Section title="Inseguridades">
        <TagListEditor
          value={draft.insecurities}
          onChange={(next) => update('insecurities', next)}
          suggestions={insecuritySuggestions}
          maxTags={8}
          placeholder="Escribe una inseguridad y presiona Enter..."
        />
      </Section>
    </div>
  )
}
