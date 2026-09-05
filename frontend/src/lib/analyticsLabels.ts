import type { Gender } from '../types'

// Compartido entre AnalyticsPage.tsx y WorldMapCard.tsx — mismas etiquetas
// en los dos lugares donde se muestra género/intención.
export const GENDER_LABELS: Record<Gender, string> = {
  MALE: 'Hombres',
  FEMALE: 'Mujeres',
  TRANS: 'Trans',
  OTHER: 'Otro',
}

export const INTENTION_LABELS: Record<string, string> = {
  RELATIONSHIP: 'Una relación',
  CASUAL: 'Conocer a alguien especial',
  INTERCULTURAL: 'Una conexión intercultural',
  NEW_EXPERIENCES: 'Nuevas experiencias',
}
