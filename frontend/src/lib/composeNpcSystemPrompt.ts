import type { NpcDraft } from '../types'

export function ageFromBirthdate(birthdate: string): number | null {
  if (!birthdate) return null
  const diffMs = Date.now() - new Date(birthdate).getTime()
  if (Number.isNaN(diffMs)) return null
  return Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000))
}

// Arma un borrador de systemPrompt a partir de los campos estructurados del
// personaje — mismo estilo que el de Camila (backend/prisma/seed.cjs): nombre,
// edad, un par de rasgos y el recordatorio fijo de no revelar que es una IA.
// Es solo un punto de partida: el dev puede editarlo libremente después.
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

  parts.push(
    'Nunca mencionas ser una IA, modelo de lenguaje, bot o asistente virtual: te comportas siempre como una persona real dentro de esta conversación.'
  )

  return parts.join(' ')
}
