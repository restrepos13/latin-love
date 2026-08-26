import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { Navbar } from '../components/Navbar'
import { api } from '../lib/api'
import type { AuditChatTurn } from '../types'

const SUGGESTED_PROMPTS = [
  '¿Qué ha pasado hoy?',
  '¿Hay algo raro en el sistema ahora mismo?',
  '¿Cuáles son los errores más frecuentes?',
]

export function AuditChatPage() {
  const [history, setHistory] = useState<AuditChatTurn[]>([])
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  async function send(message: string) {
    const text = message.trim()
    if (!text || isSending) return
    setError(null)
    setDraft('')
    const nextHistory: AuditChatTurn[] = [...history, { role: 'user', content: text }]
    setHistory(nextHistory)
    setIsSending(true)
    try {
      const { data } = await api.post<{ reply: string }>('/admin/audit-chat', {
        history: history,
        message: text,
      })
      setHistory([...nextHistory, { role: 'assistant', content: data.reply }])
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo generar una respuesta.')
    } finally {
      setIsSending(false)
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void send(draft)
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold text-brand-600">Diagnóstico con IA</h1>
        <p className="mt-1 text-sm text-gray-500">
          Pregúntale qué está pasando en el sistema — ve los errores recientes, reportes pendientes,
          estado de los personajes IA y más, en tiempo real.
        </p>

        <div className="mt-4 flex-1 rounded-xl bg-white p-4 shadow-sm">
          {history.length === 0 && (
            <div>
              <p className="text-sm text-gray-400">Prueba con:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void send(prompt)}
                    className="rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-600 hover:border-brand-400 hover:text-brand-600"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {history.map((turn, index) => (
              <div key={index} className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm whitespace-pre-wrap ${
                    turn.role === 'user' ? 'bg-brand-500 text-white' : 'bg-gray-100 text-gray-800'
                  }`}
                >
                  {turn.content}
                </div>
              </div>
            ))}
            {isSending && <p className="text-xs text-gray-400">Pensando...</p>}
          </div>
          <div ref={bottomRef} />
        </div>

        {error && <p className="mt-2 text-sm text-red-500">{error}</p>}

        <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Escribe tu pregunta..."
            className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSending}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            Enviar
          </button>
        </form>
      </main>
    </div>
  )
}
