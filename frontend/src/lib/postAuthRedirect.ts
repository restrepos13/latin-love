import { api } from './api'
import type { User } from '../types'

export async function resolvePostAuthPath(): Promise<string> {
  const { data: me } = await api.get<User>('/auth/me')
  if (me.role === 'ADMIN' || me.role === 'DEV') return '/admin'

  const { data: profile } = await api.get('/profile/me')
  return profile ? '/discover' : '/onboarding'
}
