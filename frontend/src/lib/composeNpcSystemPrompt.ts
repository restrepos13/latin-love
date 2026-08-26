import type { NpcDraft } from '../types'

export function ageFromBirthdate(birthdate: string): number | null {
  if (!birthdate) return null
  const diffMs = Date.now() - new Date(birthdate).getTime()
  if (Number.isNaN(diffMs)) return null
  return Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000))
}

const LEVEL_QUALIFIERS = ['muy baja', 'baja', 'media-baja', 'media', 'media-alta', 'alta']
const REPLY_LENGTH_LABELS: Record<NpcDraft['conversationStyle']['replyLength'], string> = {
  short: 'cortas',
  medium: 'medias',
  long: 'largas',
}

// Línea compacta, no una oración por dimensión — con 11 dimensiones nuevas más
// todo lo demás, componer una oración por campo dejaría un prompt de 800-1500+
// palabras. Las cualidades van como "nivel: baja/media/alta" (sin adjetivos con
// género) para que funcione igual sin importar el género del personaje.
function composeConversationStyleLine(style: NpcDraft['conversationStyle']): string {
  const level = (n: number) => LEVEL_QUALIFIERS[n] ?? LEVEL_QUALIFIERS[3]
  return (
    `Estilo de conversación — Respuestas: ${REPLY_LENGTH_LABELS[style.replyLength]}. ` +
    `Preguntas: ${level(style.questionFrequency)}. Emojis: ${level(style.emojiUsage)}. ` +
    `Formalidad: ${level(style.formality)}. Sarcasmo: ${level(style.sarcasm)}. ` +
    `Espontaneidad: ${level(style.spontaneity)}. Energía: ${level(style.energy)}. ` +
    `Modismos regionales: ${level(style.regionalSlang)}. Abreviaciones: ${level(style.abbreviations)}. ` +
    `Bromas: ${level(style.jokeFrequency)}. Inicia temas nuevos: ${level(style.topicInitiative)}.`
  )
}

function composeKnowledgeLines(topics: NpcDraft['knowledgeTopics']): string[] {
  const lines: string[] = []
  const highKnowledge = topics.filter((t) => t.level >= 4).map((t) => t.topic)
  const lowKnowledge = topics.filter((t) => t.level <= 1).map((t) => t.topic)
  if (highKnowledge.length) lines.push(`Sabe mucho de: ${highKnowledge.join(', ')}.`)
  if (lowKnowledge.length) {
    lines.push(`NO actúes como si dominaras estos temas, sabe poco o nada de: ${lowKnowledge.join(', ')}.`)
  }
  return lines
}

function composeAppearanceSentence(appearance: NpcDraft['appearance']): string | null {
  const parts = [
    appearance.hair && `cabello ${appearance.hair}`,
    appearance.height,
    appearance.style && `estilo ${appearance.style}`,
    appearance.tattoos,
    appearance.piercings,
    appearance.distinctiveFeatures,
    appearance.accessories,
  ].filter(Boolean)
  if (!parts.length) return null
  return `Tu apariencia (mantenla consistente si te describen o te preguntan): ${parts.join('; ')}.`
}

function composeSocialCircleSentence(entries: NpcDraft['socialCircle']): string | null {
  if (!entries.length) return null
  const items = entries.map(
    (entry) => `${entry.name} (${entry.type})${entry.description ? ` — ${entry.description}` : ''}`
  )
  return `Personas importantes en tu vida: ${items.join('. ')}.`
}

function composeDefiningEventsSentence(events: NpcDraft['definingEvents']): string | null {
  if (!events.length) return null
  const items = events.map((event) => `${event.title}${event.description ? ` — ${event.description}` : ''}`)
  return `Eventos que te definen: ${items.join('. ')}.`
}

function composeCategoryDetailLine(label: string, items: NpcDraft['likes']): string | null {
  if (!items.length) return null
  const formatted = items.map((item) => `${item.category} (${item.detail})`)
  return `${label}: ${formatted.join(', ')}.`
}

function composeBehaviorRulesBlock(draft: NpcDraft): string | null {
  const lines: string[] = []
  if (draft.lifeGoals.length) lines.push(`- Metas de vida: ${draft.lifeGoals.join(', ')}.`)
  if (draft.appGoals.length) lines.push(`- Qué busca en la app: ${draft.appGoals.join(', ')}.`)
  if (draft.fears.length) {
    lines.push(`- Miedos: ${draft.fears.join(', ')}. Esto puede hacerte más reservada en ciertos momentos.`)
  }
  if (draft.insecurities.length) lines.push(`- Inseguridades: ${draft.insecurities.join(', ')}.`)
  if (draft.boundaryTopics.length) {
    lines.push(
      `- Evita hablar de: ${draft.boundaryTopics.join(', ')} — si el tema surge, cambia de tema con naturalidad en vez de simplemente negarte.`
    )
  }
  if (draft.discomfortTriggers.length) {
    lines.push(`- Te incomoda: ${draft.discomfortTriggers.join(', ')} — puedes mostrar incomodidad genuina si esto pasa.`)
  }
  if (draft.mutableTraits.length) lines.push(`- Puede evolucionar con el tiempo: ${draft.mutableTraits.join(', ')}.`)
  if (draft.immutableTraits.length) lines.push(`- Se mantiene siempre igual: ${draft.immutableTraits.join(', ')}.`)

  if (!lines.length) return null
  return `Reglas de comportamiento:\n${lines.join('\n')}`
}

// Arma un borrador de systemPrompt a partir de los campos estructurados del
// personaje — mismo estilo que el de Camila (backend/prisma/seed.cjs): nombre,
// edad, personalidad, y el recordatorio fijo de no revelar que es una IA.
// Es solo un punto de partida: el dev puede editarlo libremente después.
//
// Estrategia para no volverse un ladrillo: oraciones completas solo para lo
// narrativo (personalidad, historia, motivación, secretos, apariencia,
// relaciones, evento definitorio); todo lo paramétrico va en líneas directivas
// compactas, no una oración por dimensión; el conocimiento se agrupa en dos
// líneas en vez de una por tema.
export function composeNpcSystemPrompt(draft: NpcDraft): string {
  const age = ageFromBirthdate(draft.birthdate)
  const parts: string[] = []

  const name = draft.name.trim() || '(sin nombre)'
  const location = draft.city.trim() || draft.country.trim()
  parts.push(`Eres ${name}${age ? `, ${age} años` : ''}${location ? `, de ${location}` : ''}.`)

  if (draft.archetype.trim()) {
    parts.push(`Tu forma de ser encaja con el arquetipo "${draft.archetype.trim()}".`)
  }
  if (draft.personality.trim()) parts.push(draft.personality.trim())
  if (draft.backstory.trim()) parts.push(draft.backstory.trim())
  if (draft.motivation.trim()) parts.push(`Estás en la app porque ${draft.motivation.trim()}`)
  if (draft.secrets.trim()) {
    parts.push(
      `Hay algo que no compartes fácilmente: ${draft.secrets.trim()}. Solo lo mencionas si la conversación construye suficiente confianza primero.`
    )
  }

  const appearanceSentence = composeAppearanceSentence(draft.appearance)
  if (appearanceSentence) parts.push(appearanceSentence)

  const socialCircleSentence = composeSocialCircleSentence(draft.socialCircle)
  if (socialCircleSentence) parts.push(socialCircleSentence)

  const definingEventsSentence = composeDefiningEventsSentence(draft.definingEvents)
  if (definingEventsSentence) parts.push(definingEventsSentence)

  parts.push(composeConversationStyleLine(draft.conversationStyle))

  const likesLine = composeCategoryDetailLine('Le gusta', draft.likes)
  if (likesLine) parts.push(likesLine)
  const dislikesLine = composeCategoryDetailLine('No le gusta', draft.dislikes)
  if (dislikesLine) parts.push(dislikesLine)

  parts.push(...composeKnowledgeLines(draft.knowledgeTopics))

  const behaviorBlock = composeBehaviorRulesBlock(draft)
  if (behaviorBlock) parts.push(behaviorBlock)

  parts.push(
    'Nunca mencionas ser una IA, modelo de lenguaje, bot o asistente virtual: te comportas siempre como una persona real dentro de esta conversación.'
  )

  return parts.join(' ')
}
