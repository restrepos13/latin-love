import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '../lib/api'
import type { AuthResponse, RegisterResponse, RequestPasswordResetResponse, StaffLoginResponse, User } from '../types'

interface AuthState {
  user: User | null
  accessToken: string | null
  setToken: (token: string | null) => void
  setUser: (user: User | null) => void
  fetchMe: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  staffLogin: (email: string, password: string) => Promise<StaffLoginResponse>
  staffLoginVerify2FA: (pendingToken: string, code: string) => Promise<void>
  register: (email: string, password: string, source?: string) => Promise<RegisterResponse>
  verifyOtp: (email: string, code: string) => Promise<void>
  acceptStaffInvite: (token: string, password: string) => Promise<void>
  resendVerification: (email: string) => Promise<{ devVerificationCode?: string }>
  requestPasswordReset: (email: string) => Promise<RequestPasswordResetResponse>
  resetPassword: (email: string, code: string, password: string) => Promise<void>
  acceptTerms: () => Promise<void>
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
      // Ruta aparte del login normal — el backend solo emite un token acá si
      // la cuenta es ADMIN/DEV, verificado del lado del servidor antes de
      // firmar nada (ver /auth/staff-login en auth.router.ts). No asume
      // éxito directo: si la cuenta tiene 2FA, la respuesta trae
      // requires2FA + pendingToken en vez de un accessToken, y quien llama
      // (StaffLoginPage) decide qué pantalla mostrar.
      staffLogin: async (email, password) => {
        const { data } = await api.post<StaffLoginResponse>('/auth/staff-login', { email, password })
        if (data.accessToken) set({ accessToken: data.accessToken })
        return data
      },
      staffLoginVerify2FA: async (pendingToken, code) => {
        const { data } = await api.post<AuthResponse>('/auth/staff-login/2fa', { pendingToken, code })
        set({ accessToken: data.accessToken })
      },
      register: async (email, password, source) => {
        const { data } = await api.post<RegisterResponse>('/auth/register', { email, password, source })
        set({ accessToken: data.accessToken })
        return data
      },
      verifyOtp: async (email, code) => {
        const { data } = await api.post<AuthResponse>('/auth/verify-otp', { email, code })
        set({ accessToken: data.accessToken })
      },
      acceptStaffInvite: async (token, password) => {
        const { data } = await api.post<AuthResponse>('/auth/accept-staff-invite', { token, password })
        set({ accessToken: data.accessToken })
      },
      resendVerification: async (email) => {
        const { data } = await api.post<{ devVerificationCode?: string }>(
          '/auth/resend-verification',
          { email },
        )
        return data
      },
      requestPasswordReset: async (email) => {
        const { data } = await api.post<RequestPasswordResetResponse>(
          '/auth/request-password-reset',
          { email },
        )
        return data
      },
      resetPassword: async (email, code, password) => {
        const { data } = await api.post<AuthResponse>('/auth/reset-password', { email, code, password })
        set({ accessToken: data.accessToken })
      },
      acceptTerms: async () => {
        await api.post('/auth/accept-terms')
        set((state) => (state.user ? { user: { ...state.user, termsAcceptedAt: new Date().toISOString() } } : state))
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
