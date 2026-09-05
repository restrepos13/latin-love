import { useEffect, useState } from 'react'
import { AdminShell } from '../../components/admin/AdminShell'
import { Card, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'

type DocType = 'terms' | 'privacy'

const DOC_LABELS: Record<DocType, string> = {
  terms: 'Términos y Condiciones',
  privacy: 'Política de Privacidad',
}

interface DocState {
  content: string
  updatedAt: string | null
  isLoading: boolean
  isSaving: boolean
  error: string | null
  notice: string | null
}

const EMPTY_DOC_STATE: DocState = {
  content: '',
  updatedAt: null,
  isLoading: true,
  isSaving: false,
  error: null,
  notice: null,
}

function DocumentEditor({ type }: { type: DocType }) {
  const [state, setState] = useState<DocState>(EMPTY_DOC_STATE)

  function load() {
    setState((current) => ({ ...current, isLoading: true, error: null }))
    api
      .get<{ content: string; updatedAt: string | null }>(`/legal/${type}`)
      .then((res) =>
        setState((current) => ({ ...current, content: res.data.content, updatedAt: res.data.updatedAt, isLoading: false }))
      )
      .catch(() => setState((current) => ({ ...current, isLoading: false, error: 'No se pudo cargar el contenido.' })))
  }

  useEffect(load, [type])

  async function save() {
    setState((current) => ({ ...current, isSaving: true, error: null, notice: null }))
    try {
      const { data } = await api.put<{ content: string; updatedAt: string | null }>(`/admin/legal/${type}`, {
        content: state.content,
      })
      setState((current) => ({
        ...current,
        content: data.content,
        updatedAt: data.updatedAt,
        isSaving: false,
        notice: 'Guardado.',
      }))
    } catch {
      setState((current) => ({ ...current, isSaving: false, error: 'No se pudo guardar. Intenta de nuevo.' }))
    }
  }

  return (
    <Card
      title={DOC_LABELS[type]}
      description={
        state.updatedAt
          ? `Última edición desde el panel: ${new Date(state.updatedAt).toLocaleString()}`
          : 'Todavía no se ha editado desde el panel — se muestra el texto por defecto.'
      }
      actions={
        <button
          type="button"
          onClick={() => void save()}
          disabled={state.isLoading || state.isSaving}
          className="rounded-lg bg-brand-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {state.isSaving ? 'Guardando...' : 'Guardar'}
        </button>
      }
    >
      {state.isLoading && <p className="text-sm text-gray-400">Cargando...</p>}
      {state.error && <p className="mb-2 text-sm text-red-600">{state.error}</p>}
      {state.notice && <p className="mb-2 text-sm text-emerald-600">{state.notice}</p>}
      {!state.isLoading && (
        <textarea
          value={state.content}
          onChange={(event) => setState((current) => ({ ...current, content: event.target.value, notice: null }))}
          rows={22}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-xs leading-relaxed focus:border-brand-500 focus:outline-none"
          spellCheck={false}
        />
      )}
      <p className="mt-2 text-xs text-gray-400">
        Formato: título en las primeras 3 líneas, un párrafo que empiece con "IMPORTANTE:" se resalta como aviso,
        "1. Encabezado" para cada sección, líneas que empiecen con "•" para listas. Deja una línea en blanco entre
        bloques.
      </p>
    </Card>
  )
}

export function LegalDocumentsPage() {
  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-4xl px-5 py-7">
        <PageHeader
          title="Términos y Privacidad"
          description="El texto que se muestra en /terms, /privacy y en el modal de aceptación al registrarse. Un abogado debe revisar cualquier cambio antes de publicarlo — esto solo edita lo que se muestra, no valida el contenido legal."
        />
        <div className="mt-6 flex flex-col gap-6">
          <DocumentEditor type="terms" />
          <DocumentEditor type="privacy" />
        </div>
      </main>
    </AdminShell>
  )
}
