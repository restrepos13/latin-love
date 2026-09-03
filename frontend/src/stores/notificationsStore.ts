import { create } from 'zustand'

// Compartido entre AppShell (el número del badge en el sidebar) y
// NotificationsPage (quien de verdad marca cosas como leídas) — antes cada
// uno tenía su propio useState, así que el badge solo se ponía al día al
// navegar a otra ruta, nunca mientras la persona seguía parada en
// /notifications viendo cómo se marcaban leídas.
interface NotificationsState {
  unreadCount: number
  setUnreadCount: (count: number) => void
  incrementUnreadCount: () => void
  decrementUnreadCount: () => void
}

export const useNotificationsStore = create<NotificationsState>()((set) => ({
  unreadCount: 0,
  setUnreadCount: (count) => set({ unreadCount: count }),
  incrementUnreadCount: () => set((state) => ({ unreadCount: state.unreadCount + 1 })),
  decrementUnreadCount: () => set((state) => ({ unreadCount: Math.max(0, state.unreadCount - 1) })),
}))
