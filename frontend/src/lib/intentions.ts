import type { TFunction } from 'i18next'
import type { Intention } from '../types'

export interface IntentionOption {
  value: Intention
  icon: string
  titleKey: string
  descriptionKey: string
}

// title/description viven en el namespace "common" (claves "intentions.*")
// en vez de texto literal acá, porque este archivo lo consumen componentes
// de varios namespaces distintos (discover, explore, onboarding, profile) —
// cada quien llama t() con la clave completa "common:intentions...".
export const INTENTION_OPTIONS: IntentionOption[] = [
  {
    value: 'RELATIONSHIP',
    icon: '💕',
    titleKey: 'common:intentions.RELATIONSHIP.title',
    descriptionKey: 'common:intentions.RELATIONSHIP.description',
  },
  {
    value: 'CASUAL',
    icon: '💬',
    titleKey: 'common:intentions.CASUAL.title',
    descriptionKey: 'common:intentions.CASUAL.description',
  },
  {
    value: 'INTERCULTURAL',
    icon: '🌍',
    titleKey: 'common:intentions.INTERCULTURAL.title',
    descriptionKey: 'common:intentions.INTERCULTURAL.description',
  },
  {
    value: 'NEW_EXPERIENCES',
    icon: '✨',
    titleKey: 'common:intentions.NEW_EXPERIENCES.title',
    descriptionKey: 'common:intentions.NEW_EXPERIENCES.description',
  },
]

export function intentionTitle(value: Intention, t: TFunction): string {
  const option = INTENTION_OPTIONS.find((option) => option.value === value)
  return option ? t(option.titleKey) : value
}
