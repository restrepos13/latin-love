import { useState } from 'react'
import { KNOWLEDGE_TOPIC_SUGGESTIONS } from '../npcSuggestionPools'
import { pickRandom } from '../../../lib/pickRandom'
import { LevelSelect, Section, inputClass, type TabProps } from './shared'

const MAX_TOPICS = 30

export function KnowledgeTab({ draft, update }: TabProps) {
  const [topicSuggestions] = useState(() => pickRandom(KNOWLEDGE_TOPIC_SUGGESTIONS, 10))
  const [newTopic, setNewTopic] = useState('')

  function addTopic(topic: string) {
    const trimmed = topic.trim()
    if (!trimmed || draft.knowledgeTopics.length >= MAX_TOPICS) return
    if (draft.knowledgeTopics.some((t) => t.topic.toLowerCase() === trimmed.toLowerCase())) {
      setNewTopic('')
      return
    }
    update('knowledgeTopics', [...draft.knowledgeTopics, { topic: trimmed, level: 3 }])
    setNewTopic('')
  }

  function updateLevel(topic: string, level: number) {
    update(
      'knowledgeTopics',
      draft.knowledgeTopics.map((t) => (t.topic === topic ? { ...t, level } : t))
    )
  }

  function removeTopic(topic: string) {
    update(
      'knowledgeTopics',
      draft.knowledgeTopics.filter((t) => t.topic !== topic)
    )
  }

  const availableSuggestions = topicSuggestions.filter(
    (suggestion) => !draft.knowledgeTopics.some((t) => t.topic.toLowerCase() === suggestion.toLowerCase())
  )

  return (
    <Section
      title="Nivel de conocimiento por tema"
      hint="No queremos personajes que lo sepan todo. 0 = no sabe nada, 5 = experto o apasionado. Antes de responder sobre un tema, el sistema debe considerar este nivel."
    >
      <div className="flex flex-col gap-2">
        {draft.knowledgeTopics.map((item) => (
          <div key={item.topic} className="flex items-center gap-2">
            <span className="flex-1 text-sm font-medium text-gray-800">{item.topic}</span>
            <div className="w-40">
              <LevelSelect value={item.level} onChange={(level) => updateLevel(item.topic, level)} />
            </div>
            <button
              type="button"
              onClick={() => removeTopic(item.topic)}
              className="text-gray-400 hover:text-gray-600"
              aria-label={`Quitar ${item.topic}`}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {draft.knowledgeTopics.length < MAX_TOPICS && (
        <div className="flex gap-2">
          <input
            value={newTopic}
            onChange={(event) => setNewTopic(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addTopic(newTopic)
              }
            }}
            placeholder="Nuevo tema (ej: Anime, Finanzas, Fútbol)..."
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => addTopic(newTopic)}
            className="shrink-0 rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200"
          >
            Agregar
          </button>
        </div>
      )}

      {availableSuggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {availableSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => addTopic(suggestion)}
              className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:border-brand-400 hover:text-brand-600"
            >
              + {suggestion}
            </button>
          ))}
        </div>
      )}
    </Section>
  )
}
