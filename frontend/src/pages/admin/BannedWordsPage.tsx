import { useEffect, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { AdminShell } from '../../components/admin/AdminShell'
import { Card, EmptyState, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'
import type { BannedWord } from '../../types'

export function BannedWordsPage() {
  const [words, setWords] = useState<BannedWord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [newTerm, setNewTerm] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function load() {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<BannedWord[]>('/admin/banned-words')
      .then((res) => setWords(res.data))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(load, [])

  async function addWord(event: FormEvent) {
    event.preventDefault()
    const term = newTerm.trim()
    if (!term || isSaving) return

    setIsSaving(true)
    setError(null)
    try {
      const { data } = await api.post<BannedWord>('/admin/banned-words', { term })
      setWords((current) => [...current, data])
      setNewTerm('')
    } catch (err) {
      // El backend responde 409 si el término ya existe — antes ese error se
      // perdía y el campo simplemente no hacía nada al enviar.
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo agregar el término.')
    } finally {
      setIsSaving(false)
    }
  }

  async function removeWord(id: string) {
    const previous = words
    setWords((current) => current.filter((word) => word.id !== id))
    try {
      await api.delete(`/admin/banned-words/${id}`)
    } catch {
      setWords(previous)
      setError('No se pudo quitar el término.')
    }
  }

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-3xl px-5 py-7">
        <PageHeader
          title="Palabras prohibidas"
          description="Cualquier mensaje que contenga uno de estos términos se bloquea antes de enviarse. Los números de teléfono ya se bloquean automáticamente, no hace falta agregarlos."
        />

        <div className="mt-6 flex flex-col gap-4">
          <Card title="Agregar término">
            <form onSubmit={addWord} className="flex flex-wrap gap-2">
              <input
                value={newTerm}
                onChange={(event) => setNewTerm(event.target.value)}
                placeholder="Palabra o frase a bloquear..."
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newTerm.trim() || isSaving}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {isSaving ? 'Agregando...' : 'Agregar'}
              </button>
            </form>
            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            <p className="mt-2 text-xs text-gray-500">
              La coincidencia no distingue mayúsculas y busca el término dentro del mensaje, así que
              una palabra corta puede bloquear frases que no esperabas.
            </p>
          </Card>

          <Card title="Términos bloqueados" description={`${words.length} en la lista`}>
            {isLoading ? (
              <p className="py-4 text-sm text-gray-500">Cargando...</p>
            ) : loadError ? (
              <div className="flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                <span>No se pudo cargar la lista.</span>
                <button type="button" onClick={load} className="font-semibold underline">
                  Reintentar
                </button>
              </div>
            ) : words.length === 0 ? (
              <EmptyState
                icon="🚫"
                title="No hay términos bloqueados"
                hint="Los mensajes solo se filtran por números de teléfono hasta que agregues alguno."
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                {words.map((word) => (
                  <span
                    key={word.id}
                    className="flex items-center gap-1.5 rounded-full bg-gray-100 py-1 pr-1.5 pl-3 text-sm text-gray-700"
                  >
                    {word.term}
                    <button
                      type="button"
                      onClick={() => void removeWord(word.id)}
                      aria-label={`Quitar ${word.term}`}
                      className="flex h-5 w-5 items-center justify-center rounded-full text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            )}
          </Card>
        </div>
      </main>
    </AdminShell>
  )
}
