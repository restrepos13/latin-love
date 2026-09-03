import type { Affinity } from '../types'

// Clave del namespace "common" ("affinity.*"), no texto literal — lo
// consumen componentes de namespaces distintos (discover, likes), cada uno
// llama t() con la clave completa "common:affinity...".
export const AFFINITY_LABEL_KEY: Record<Affinity, string> = {
  LOW: 'common:affinity.low',
  MEDIUM: 'common:affinity.medium',
  HIGH: 'common:affinity.high',
}
