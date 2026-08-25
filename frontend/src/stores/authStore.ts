import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '../lib/api'
import type { AuthResponse, RegisterResponse, User } from '../types'

interface AuthState {
  user: User | null
  accessToken: string | null
  setToken: (token: string | null) => void
  setUser: (user: User | null) => void
  fetchMe: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  register: (email: string, password: string) => Promise<RegisterResponse>
  resendVerification: (email: string) => Promise<void>
  logout: () => Promise<void>
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      setToken: (token) => set({ accessToken: token }),
      setUser: (user) => set({ user }),
      fetchMe: async () => {
        const { data } = await api.get<User>('/auth/me')
        set({ user: data })
      },
      login: async (email, password) => {
        const { data } = await api.post<AuthResponse>('/auth/login', { email, password })
        set({ accessToken: data.accessToken })
      },
      register: async (email, password) => {
        const { data } = await api.post<RegisterResponse>('/auth/register', { email, password })
        return data
      },
      resendVerification: async (email) => {
        await api.post('/auth/resend-verification', { email })
      },
      logout: async () => {
        try {
          await api.post('/auth/logout')
        } finally {
          set({ accessToken: null, user: null })
        }
      },
    }),
    {
      name: 'latinlove-auth',
      partialize: (state) => ({ accessToken: state.accessToken }),
    },
  ),
)
