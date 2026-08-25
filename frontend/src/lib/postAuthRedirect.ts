import { api } from './api'

export async function resolvePostAuthPath(): Promise<string> {
  const { data } = await api.get('/profile/me')
  return data ? '/discover' : '/onboarding'
}
