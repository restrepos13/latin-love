import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { api } from '../lib/api'

interface MessageRequestModalProps {
  targetUserId: string
  targetName: string
  onClose: () => void
}

export function MessageRequestModal({ targetUserId, targetName, onClose }: MessageRequestModalProps) {
  const navigate = useNavigate()
  const [body, setBody] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!body.trim()) return
    setIsSubmitting(true)
    setError(null)
    try {
      const { data } = await api.post<{ matchId: string }>('/likes/message-request', {
        toUserId: targetUserId,
        body: body.trim(),
      })
      navigate(`/matches/${data.matchId}`)
    } catch {
      setError('No se pudo enviar el mensaje.')
    } finally {
      setIsSubmitting(false)
    }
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
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
      >
        <form onSubmit={handleSubmit}>
          <h2 className="text-lg font-bold text-gray-800">Escribir a {targetName}</h2>
          <textarea
            required
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Escribe tu primer mensaje..."
            rows={4}
            className="mt-3 w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg px-4 py-2 font-semibold text-gray-500 hover:bg-gray-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSubmitting ? 'Enviando...' : 'Enviar'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
}
