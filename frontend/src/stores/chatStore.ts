import { create } from 'zustand'
import { api } from '../lib/api'
import type { ChatMessage, MessagesPage } from '../types'

interface ChatState {
  messagesByMatch: Record<string, ChatMessage[]>
  typingByMatch: Record<string, boolean>
  // Cursor para pedir la página MÁS VIEJA que la que ya está cargada — null
  // cuando no se sabe todavía (no se ha cargado nada) o cuando ya no hay más
  // historial atrás.
  cursorByMatch: Record<string, string | null>
  fetchMessages: (matchId: string) => Promise<void>
  fetchOlderMessages: (matchId: string) => Promise<void>
  addMessage: (message: ChatMessage) => void
  setTyping: (matchId: string, isTyping: boolean) => void
  markRead: (matchId: string, readerId: string) => void
}

export const useChatStore = create<ChatState>((set, get) => ({
  messagesByMatch: {},
  typingByMatch: {},
  cursorByMatch: {},
  fetchMessages: async (matchId) => {
    const { data } = await api.get<MessagesPage>(`/matches/${matchId}/messages`)
    set((state) => ({
      messagesByMatch: { ...state.messagesByMatch, [matchId]: data.messages },
      cursorByMatch: { ...state.cursorByMatch, [matchId]: data.nextCursor ?? null },
    }))
  },
  // Antepone una página más vieja a la ya cargada — la paginación por cursor
  // ya existía en el backend, pero nada en el frontend la llamaba, así que
  // cualquier chat con más de 20 mensajes dejaba los viejos inalcanzables.
  fetchOlderMessages: async (matchId) => {
    const cursor = get().cursorByMatch[matchId]
    if (!cursor) return
    const { data } = await api.get<MessagesPage>(`/matches/${matchId}/messages`, { params: { cursor } })
    const existing = get().messagesByMatch[matchId] ?? []
    set((state) => ({
      messagesByMatch: { ...state.messagesByMatch, [matchId]: [...data.messages, ...existing] },
      cursorByMatch: { ...state.cursorByMatch, [matchId]: data.nextCursor ?? null },
    }))
  },
  addMessage: (message) => {
    const existing = get().messagesByMatch[message.matchId] ?? []
    if (existing.some((m) => m.id === message.id)) return
    set((state) => ({
      messagesByMatch: {
        ...state.messagesByMatch,
        [message.matchId]: [...existing, message],
      },
    }))
  },
  setTyping: (matchId, isTyping) => {
    set((state) => ({
      typingByMatch: { ...state.typingByMatch, [matchId]: isTyping },
    }))
  },
  markRead: (matchId, readerId) => {
    const existing = get().messagesByMatch[matchId]
    if (!existing) return
    set((state) => ({
      messagesByMatch: {
        ...state.messagesByMatch,
        [matchId]: existing.map((message) =>
          message.senderId !== readerId && !message.readAt
            ? { ...message, readAt: new Date().toISOString() }
            : message,
        ),
      },
    }))
  },
}))
