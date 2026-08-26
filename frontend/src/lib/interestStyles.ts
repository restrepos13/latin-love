// Coincide exactamente con el catálogo sembrado en backend/prisma/seed.cjs. Los customTags
// libres del usuario no están acá — caen en FALLBACK_EMOJI, lo cual es esperado.
const INTEREST_EMOJI: Record<string, string> = {
  Viajes: '✈️',
  Música: '🎵',
  Cine: '🎬',
  Series: '📺',
  Deportes: '⚽',
  Gym: '💪',
  Cocina: '🍳',
  Lectura: '📚',
  Arte: '🎨',
  Fotografía: '📷',
  Mascotas: '🐾',
  Naturaleza: '🌿',
  Videojuegos: '🎮',
  Baile: '💃',
  Yoga: '🧘',
  'Vida nocturna': '🌃',
  Café: '☕',
  Vino: '🍷',
  Voluntariado: '🤝',
  Moda: '👗',
}
const FALLBACK_EMOJI = '✨'

// Paleta chica cíclica en vez de un color "con sentido" por etiqueta — así cualquier tag,
// incluyendo customTags libres que no están en el catálogo, cae en un color consistente sin
// necesitar mantenimiento por cada interés nuevo.
const TAG_COLORS = [
  'bg-lime-600',
  'bg-violet-600',
  'bg-rose-700',
  'bg-sky-600',
  'bg-amber-600',
  'bg-teal-600',
]

function hashLabel(label: string): number {
  let hash = 0
  for (let i = 0; i < label.length; i += 1) {
    hash = (hash * 31 + label.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

export function tagEmoji(label: string): string {
  return INTEREST_EMOJI[label] ?? FALLBACK_EMOJI
}

export function tagColorClass(label: string): string {
  return TAG_COLORS[hashLabel(label) % TAG_COLORS.length]
}
