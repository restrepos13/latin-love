import { useEffect, useState } from 'react'
import { api } from './api'

export interface LegalContentState {
  content: string | null
  updatedAt: string | null
  isLoading: boolean
  error: boolean
}

// Público (sin sesión) — ver GET /legal/:type en el backend. Usado tanto por
// el modal de aceptación (antes de que la cuenta exista de verdad) como por
// las páginas públicas /terms y /privacy.
export function useLegalContent(type: 'terms' | 'privacy'): LegalContentState {
  const [state, setState] = useState<LegalContentState>({
    content: null,
    updatedAt: null,
    isLoading: true,
    error: false,
  })

  useEffect(() => {
    let cancelled = false
    setState({ content: null, updatedAt: null, isLoading: true, error: false })
    api
      .get<{ content: string; updatedAt: string | null }>(`/legal/${type}`)
      .then((res) => {
        if (cancelled) return
        setState({ content: res.data.content, updatedAt: res.data.updatedAt, isLoading: false, error: false })
      })
      .catch(() => {
        if (cancelled) return
        setState({ content: null, updatedAt: null, isLoading: false, error: true })
      })
    return () => {
      cancelled = true
    }
  }, [type])

  return state
}
