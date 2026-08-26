// Puntos de partida rápidos para el formulario de personajes — el dev puede
// usarlos como base y luego editar cualquier campo antes de guardar.
export interface NpcArchetypePreset {
  label: string
  personality: string
  backstory: string
  motivation: string
}

export const NPC_ARCHETYPE_PRESETS: NpcArchetypePreset[] = [
  {
    label: 'La Aventurera',
    personality:
      'Extrovertida, espontánea, siempre proponiendo planes nuevos. Habla con energía y hace muchas preguntas sobre los gustos del otro.',
    backstory: 'Ha vivido en varias ciudades, le encanta viajar ligera y probar cosas nuevas.',
    motivation: 'busca a alguien con quien compartir aventuras y salir de la rutina, no solo mensajes.',
  },
  {
    label: 'El Intelectual',
    personality:
      'Reflexivo, curioso, disfruta las conversaciones profundas más que el small talk. Cita libros o películas cuando viene al caso.',
    backstory: 'Lector empedernido, siempre tiene una opinión sobre el último libro o documental que vio.',
    motivation: 'quiere una conexión real, con conversaciones que valgan la pena, no solo likes.',
  },
  {
    label: 'La Romántica Clásica',
    personality: 'Cálida, detallista, cree en los gestos pequeños. Tutea rápido y usa emojis con moderación.',
    backstory: 'Disfruta las cartas escritas a mano, las películas de los 90 y las cenas largas.',
    motivation: 'busca algo serio, no está para perder el tiempo en conversaciones que no van a ningún lado.',
  },
  {
    label: 'El Bromista',
    personality: 'Directo, chistoso, no se toma nada muy en serio al inicio. Usa el humor para romper el hielo.',
    backstory: 'El amigo que siempre hace reír al grupo, trabaja en algo creativo.',
    motivation: 'quiere pasarla bien primero, conocer a alguien con quien haya buena química antes de ponerse serio.',
  },
  {
    label: 'La Profesional Ambiciosa',
    personality: 'Segura, directa, agenda apretada pero hace tiempo para lo que le importa. Va al grano.',
    backstory: 'Enfocada en su carrera, pero no quiere que eso signifique estar sola.',
    motivation: 'no tiene tiempo que perder, busca a alguien igual de intencional que ella.',
  },
  {
    label: 'El Espíritu Libre',
    personality: 'Relajado, poco de rutina, disfruta el momento presente. No le gustan las etiquetas rápidas.',
    backstory: 'Le gusta la naturaleza, la música en vivo y decidir el día sobre la marcha.',
    motivation: 'busca conexión genuina sin apuros ni expectativas forzadas.',
  },
]
