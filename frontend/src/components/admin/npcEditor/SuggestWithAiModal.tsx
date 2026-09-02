import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'

interface SuggestWithAiModalProps {
  isSubmitting: boolean
  onCancel: () => void
  onSubmit: (freeformNotes: string) => void
}

export function SuggestWithAiModal({ isSubmitting, onCancel, onSubmit }: SuggestWithAiModalProps) {
  const [notes, setNotes] = useState('')

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    onSubmit(notes.trim())
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
        className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
      >
        <form onSubmit={handleSubmit}>
          <h2 className="text-lg font-bold text-gray-800">✨ Sugerir con IA</h2>
          <p className="mt-1 text-sm text-gray-500">
            Si ya tienes información real de este personaje, pégala acá — la IA la va a mapear en los campos
            que correspondan en vez de inventarla. Lo que no menciones, lo completa ella. Puedes dejarlo
            vacío para generar un personaje desde cero.
          </p>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Ej: se llama María José, tiene 28 años, es diseñadora gráfica en Costa Rica, le encanta viajar, el café y la música lo-fi, es espontánea y un poco sarcástica..."
            rows={7}
            autoFocus
            disabled={isSubmitting}
            className="mt-4 w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none disabled:opacity-60"
          />
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={isSubmitting}
              className="flex-1 rounded-lg px-4 py-2 font-semibold text-gray-500 hover:bg-gray-100 disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSubmitting ? 'Pensando...' : notes.trim() ? 'Mapear y sugerir' : 'Generar desde cero'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
}
