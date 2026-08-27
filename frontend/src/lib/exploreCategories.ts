import type { Intention } from '../types'

export interface ExploreCategoryOption {
  value: Intention
  icon: string
  title: string
  description: string
}

// Deliberadamente separado de lib/intentions.ts — ese es el picker de
// intenciones del perfil/onboarding, con su propio copy y sus propios
// emojis. Este es un selector distinto (categorías de navegación de
// Explorar) que solo comparte el valor subyacente para filtrar.
export const EXPLORE_CATEGORY_OPTIONS: ExploreCategoryOption[] = [
  { value: 'RELATIONSHIP', icon: '💕', title: 'Amor', description: 'Citas y relaciones con intención' },
  { value: 'CASUAL', icon: '🤝', title: 'Amistad', description: 'Personas para conversar y compartir' },
  { value: 'NEW_EXPERIENCES', icon: '🎉', title: 'Planes', description: 'Actividades, viajes y eventos' },
  { value: 'INTERCULTURAL', icon: '💼', title: 'Negocios', description: 'Contactos y proyectos profesionales' },
]
