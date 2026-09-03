import type { Intention } from '../types'

export interface ExploreCategoryOption {
  value: Intention
  icon: string
  titleKey: string
  descriptionKey: string
}

// Deliberadamente separado de lib/intentions.ts — ese es el picker de
// intenciones del perfil/onboarding, con su propio copy y sus propios
// emojis. Este es un selector distinto (categorías de navegación de
// Explorar) que solo comparte el valor subyacente para filtrar.
// title/description viven en explore.json ("categories.options.*") — el
// único consumidor (ExplorePage) ya usa useTranslation('explore'), así que
// las claves acá son relativas a ese namespace, sin prefijo.
export const EXPLORE_CATEGORY_OPTIONS: ExploreCategoryOption[] = [
  { value: 'RELATIONSHIP', icon: '💕', titleKey: 'categories.options.RELATIONSHIP.title', descriptionKey: 'categories.options.RELATIONSHIP.description' },
  { value: 'CASUAL', icon: '🤝', titleKey: 'categories.options.CASUAL.title', descriptionKey: 'categories.options.CASUAL.description' },
  { value: 'NEW_EXPERIENCES', icon: '🎉', titleKey: 'categories.options.NEW_EXPERIENCES.title', descriptionKey: 'categories.options.NEW_EXPERIENCES.description' },
  { value: 'INTERCULTURAL', icon: '💼', titleKey: 'categories.options.INTERCULTURAL.title', descriptionKey: 'categories.options.INTERCULTURAL.description' },
]
