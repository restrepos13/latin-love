import { useState } from 'react'
import { CategoryDetailListEditor } from '../CategoryDetailListEditor'
import { TagListEditor } from '../TagListEditor'
import {
  LIKE_CATEGORY_SUGGESTIONS,
  DISLIKE_CATEGORY_SUGGESTIONS,
  BOUNDARY_TOPIC_SUGGESTIONS,
  DISCOMFORT_TRIGGER_SUGGESTIONS,
} from '../npcSuggestionPools'
import { pickRandom } from '../../../lib/pickRandom'
import { Field, Section, type TabProps } from './shared'

export function LikesLimitsTab({ draft, update }: TabProps) {
  const [likeCats] = useState(() => pickRandom(LIKE_CATEGORY_SUGGESTIONS, 6))
  const [dislikeCats] = useState(() => pickRandom(DISLIKE_CATEGORY_SUGGESTIONS, 5))
  const [boundarySuggestions] = useState(() => pickRandom(BOUNDARY_TOPIC_SUGGESTIONS, 5))
  const [discomfortSuggestions] = useState(() => pickRandom(DISCOMFORT_TRIGGER_SUGGESTIONS, 5))

  return (
    <div>
      <Section title="Le gusta" hint="Categoría + detalle — ej: 'Música: reggaetón y salsa'.">
        <CategoryDetailListEditor
          value={draft.likes}
          onChange={(next) => update('likes', next)}
          categorySuggestions={likeCats}
        />
      </Section>

      <Section title="No le gusta" hint="Los disgustos deben influir activamente en las conversaciones, no solo los gustos.">
        <CategoryDetailListEditor
          value={draft.dislikes}
          onChange={(next) => update('dislikes', next)}
          categorySuggestions={dislikeCats}
        />
      </Section>

      <Section title="Límites personales">
        <Field label="No le gusta hablar de">
          <TagListEditor
            value={draft.boundaryTopics}
            onChange={(next) => update('boundaryTopics', next)}
            suggestions={boundarySuggestions}
            maxTags={8}
            placeholder="Escribe un tema y presiona Enter..."
          />
        </Field>
        <Field label="Se incomoda con">
          <TagListEditor
            value={draft.discomfortTriggers}
            onChange={(next) => update('discomfortTriggers', next)}
            suggestions={discomfortSuggestions}
            maxTags={8}
            placeholder="Escribe una situación y presiona Enter..."
          />
        </Field>
      </Section>
    </div>
  )
}
