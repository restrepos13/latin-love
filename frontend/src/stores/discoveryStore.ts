import { create } from 'zustand'
import { api } from '../lib/api'
import type { Candidate, SwipeAction, SwipeResult } from '../types'

interface DiscoveryState {
  candidates: Candidate[]
  isLoading: boolean
  hasFetchedOnce: boolean
  exhausted: boolean
  fetchNext: () => Promise<void>
  swipe: (candidate: Candidate, action: SwipeAction) => Promise<SwipeResult>
  reset: () => void
}

export const useDiscoveryStore = create<DiscoveryState>((set, get) => ({
  candidates: [],
  isLoading: false,
  hasFetchedOnce: false,
  exhausted: false,
  fetchNext: async () => {
    if (get().isLoading || get().exhausted) return
    set({ isLoading: true })
    try {
      const { data } = await api.get<Candidate[]>('/discovery/next')
      set((state) => {
        const existingIds = new Set(state.candidates.map((c) => c.id))
        const fresh = data.filter((c) => !existingIds.has(c.id))
        return {
          candidates: [...state.candidates, ...fresh],
          hasFetchedOnce: true,
          exhausted: fresh.length === 0,
        }
      })
    } finally {
      set({ isLoading: false })
    }
  },
  swipe: async (candidate, action) => {
    set((state) => ({
      candidates: state.candidates.filter((c) => c.id !== candidate.id),
      exhausted: false,
    }))
    try {
      const { data } = await api.post<SwipeResult>('/swipes', {
        toUserId: candidate.id,
        action,
      })
      return data
    } catch (err) {
      set((state) => ({ candidates: [candidate, ...state.candidates] }))
      throw err
    }
  },
  // Se usa al aplicar nuevos filtros avanzados — los candidatos ya cargados
  // pudieron quedar de una foto vieja de las preferencias, así que se
  // descartan en vez de seguir agregando encima.
  reset: () => set({ candidates: [], hasFetchedOnce: false, exhausted: false }),
}))
