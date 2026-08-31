import { create } from 'zustand'
import { api } from '../lib/api'
import type { Candidate, SwipeAction, SwipeResult } from '../types'

interface DiscoveryState {
  candidates: Candidate[]
  isLoading: boolean
  hasFetchedOnce: boolean
  exhausted: boolean
  /**
   * Fallo real de la petición, distinto de "no quedan perfiles". Sin esto, un
   * 500 o una caída de red se veían exactamente igual que quedarse sin
   * candidatos: el usuario leía "No hay más perfiles por ahora" y no tenía
   * forma de reintentar salvo recargar la página.
   */
  loadError: boolean
  fetchNext: () => Promise<void>
  swipe: (candidate: Candidate, action: SwipeAction) => Promise<SwipeResult>
  reset: () => void
}

export const useDiscoveryStore = create<DiscoveryState>((set, get) => ({
  candidates: [],
  isLoading: false,
  hasFetchedOnce: false,
  exhausted: false,
  loadError: false,
  fetchNext: async () => {
    if (get().isLoading || get().exhausted) return
    set({ isLoading: true, loadError: false })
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
    } catch {
      // Sin este catch la promesa quedaba rechazada sin manejar y el estado
      // fingía normalidad. `exhausted` se deja en false a propósito para que
      // reintentar sea posible.
      set({ loadError: true })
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
  reset: () => set({ candidates: [], hasFetchedOnce: false, exhausted: false, loadError: false }),
}))
