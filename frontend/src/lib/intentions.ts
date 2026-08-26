import type { Intention } from '../types'

export interface IntentionOption {
  value: Intention
  icon: string
  title: string
  description: string
}

export const INTENTION_OPTIONS: IntentionOption[] = [
  {
    value: 'RELATIONSHIP',
    icon: '💕',
    title: 'Una relación',
    description: 'Algo que pueda convertirse en algo especial.',
  },
  {
    value: 'CASUAL',
    icon: '💬',
    title: 'Conocer a alguien especial',
    description: 'Empezar con una buena conversación y ver qué pasa.',
  },
  {
    value: 'INTERCULTURAL',
    icon: '🌍',
    title: 'Una conexión intercultural',
    description: 'Conocer a alguien de otra cultura y compartir experiencias.',
  },
  {
    value: 'NEW_EXPERIENCES',
    icon: '✨',
    title: 'Nuevas experiencias',
    description: 'Descubrir personas, lugares e historias diferentes.',
  },
]

export function intentionTitle(value: Intention): string {
  return INTENTION_OPTIONS.find((option) => option.value === value)?.title ?? value
}
