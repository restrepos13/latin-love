import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '../stores/authStore'
import type { AuthResponse } from '../types'

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
})

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`)
  }
  return config
})

let refreshPromise: Promise<string> | null = null

async function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<AuthResponse>(`${API_URL}/auth/refresh`, null, { withCredentials: true })
      .then((res) => res.data.accessToken)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetriableConfig | undefined

    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry) {
      return Promise.reject(error)
    }

    // /auth/refresh y /auth/(staff-)login devuelven 401 por razones propias
    // (sin cookie de refresh, credenciales incorrectas) que no tienen nada
    // que ver con un access token vencido — reintentarlas con un refresh
    // solo reemplazaba ese error real por el del refresh fallido (p. ej.
    // "Missing refresh token" en vez de "Correo o contraseña incorrectos").
    const isPreAuthRequest = ['/auth/refresh', '/auth/login', '/auth/staff-login'].some((path) =>
      originalRequest.url?.includes(path),
    )
    if (isPreAuthRequest) {
      useAuthStore.getState().setToken(null)
      return Promise.reject(error)
    }

    originalRequest._retry = true

    try {
      const accessToken = await refreshAccessToken()
      useAuthStore.getState().setToken(accessToken)
      originalRequest.headers.set('Authorization', `Bearer ${accessToken}`)
      return api(originalRequest)
    } catch (refreshError) {
      useAuthStore.getState().setToken(null)
      return Promise.reject(refreshError)
    }
  },
)
