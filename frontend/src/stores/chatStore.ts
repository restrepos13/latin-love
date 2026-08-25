import { create } from 'zustand'
import { api } from '../lib/api'
import type { ChatMessage, MessagesPage } from '../types'

interface ChatState {
  messagesByMatch: Record<string, ChatMessage[]>
  typingByMatch: Record<string, boolean>
  fetchMessages: (matchId: string) => Promise<void>
  addMessage: (message: ChatMessage) => void
  setTyping: (matchId: string, isTyping: boolean) => void
  markRead: (matchId: string, readerId: string) => void
}

export const useChatStore = create<ChatState>((set, get) => ({
  messagesByMatch: {},
  typingByMatch: {},
  fetchMessages: async (matchId) => {
    const { data } = await api.get<MessagesPage>(`/matches/${matchId}/messages`)
    set((state) => ({
      messagesByMatch: { ...state.messagesByMatch, [matchId]: data.messages },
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
