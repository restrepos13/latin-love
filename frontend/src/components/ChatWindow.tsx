import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuthStore } from '../stores/authStore'
import { useChatStore } from '../stores/chatStore'
import { getSocket } from '../lib/socket'
import type { ChatMessage } from '../types'

interface ChatWindowProps {
  matchId: string
  otherUserId: string
  /**
   * Preferencia "Mostrar siempre el mensaje original" (Idioma y traducción).
   * Cambia solo el estado inicial de cada burbuja: el enlace de alternar
   * sigue funcionando, así que quien la tenga activa puede igual esconder el
   * original en un mensaje puntual sin cambiar el ajuste.
   */
  showOriginalAlways?: boolean
  /**
   * Deja el cuadro de escribir ya lleno con un texto (ej. un tip de Cupido
   * IA) sin mandarlo — la persona lo revisa, lo edita si quiere, y decide si
   * lo envía. Nunca se manda nada en su nombre sin que lo vea primero.
   */
  initialDraft?: string
}

let typingTimeout: ReturnType<typeof setTimeout> | undefined
const EMPTY_MESSAGES: ChatMessage[] = []

export function ChatWindow({ matchId, otherUserId, showOriginalAlways = false, initialDraft = '' }: ChatWindowProps) {
  const accessToken = useAuthStore((state) => state.accessToken)
  const messages = useChatStore((state) => state.messagesByMatch[matchId] ?? EMPTY_MESSAGES)
  const isOtherTyping = useChatStore((state) => state.typingByMatch[matchId] ?? false)
  const fetchMessages = useChatStore((state) => state.fetchMessages)
  const addMessage = useChatStore((state) => state.addMessage)
  const setTyping = useChatStore((state) => state.setTyping)
  const markRead = useChatStore((state) => state.markRead)
  const [draft, setDraft] = useState(initialDraft)
  const [sendError, setSendError] = useState<string | null>(null)
  const [showingOriginal, setShowingOriginal] = useState<Set<string>>(new Set())
  const [historyError, setHistoryError] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  function toggleOriginal(messageId: string) {
    setShowingOriginal((current) => {
      const next = new Set(current)
      if (next.has(messageId)) next.delete(messageId)
      else next.add(messageId)
      return next
    })
  }

  useEffect(() => {
    // Sin el catch, un fallo al cargar el historial quedaba como promesa
    // rechazada sin manejar y el chat se veía vacío, como si la conversación
    // no tuviera mensajes.
    setHistoryError(false)
    fetchMessages(matchId).catch(() => setHistoryError(true))
  }, [matchId, fetchMessages])

  useEffect(() => {
    const socket = getSocket(accessToken)
    if (!socket) return

    function handleMessage(message: ChatMessage) {
      if (message.matchId !== matchId) return
      addMessage(message)
      if (message.senderId === otherUserId) {
        socket?.emit('read', { matchId })
      }
    }

    function handleTyping(payload: { matchId: string; userId: string }) {
      if (payload.matchId !== matchId || payload.userId !== otherUserId) return
      setTyping(matchId, true)
      window.clearTimeout(typingTimeout)
      typingTimeout = setTimeout(() => setTyping(matchId, false), 3000)
    }

    function handleRead(payload: { matchId: string; readerId: string }) {
      if (payload.matchId !== matchId) return
      markRead(matchId, payload.readerId)
    }

    socket.on('message:new', handleMessage)
    socket.on('typing', handleTyping)
    socket.on('read', handleRead)
    socket.emit('read', { matchId })

    return () => {
      socket.off('message:new', handleMessage)
      socket.off('typing', handleTyping)
      socket.off('read', handleRead)
    }
  }, [accessToken, matchId, otherUserId, addMessage, setTyping, markRead])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  function handleSend(event: FormEvent) {
    event.preventDefault()
    const body = draft.trim()
    if (!body) return
    setSendError(null)
    getSocket(accessToken)?.emit(
      'message:send',
      { matchId, body },
      (response: { ok: boolean; reason?: string }) => {
        if (response?.ok) {
          setDraft('')
        } else if (response?.reason === 'phone_number' || response?.reason === 'banned_word') {
          setSendError('No se permite compartir números de teléfono ni otras apps de mensajería.')
        } else {
          setSendError('No se pudo enviar el mensaje.')
        }
      },
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {messages.map((message) => {
          const isMine = message.senderId !== otherUserId
          // El propio mensaje siempre se ve tal cual se escribió — la
          // traducción es para quien lo recibe, no para quien lo mandó.
          const isShowingOriginal = showingOriginal.has(message.id)
          const displayBody = isMine || isShowingOriginal || !message.translatedBody ? message.body : message.translatedBody
          return (
            <div key={message.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${
                  isMine ? 'bg-brand-500 text-white' : 'bg-gray-100 text-gray-800'
                }`}
              >
                {displayBody}
                {isMine && (
                  <span className={`ml-2 text-xs ${message.readAt ? 'text-white' : 'text-white/60'}`}>
                    {message.readAt ? '✓✓' : '✓'}
                  </span>
                )}
                {/* Con la preferencia activa el original va debajo, visible a la
                    vez que la traducción — por eso ahí no hace falta el enlace
                    de alternar: no habría nada que revelar. */}
                {!isMine && message.translatedBody && showOriginalAlways && (
                  <p className="mt-1 border-t border-gray-200 pt-1 text-xs text-gray-500 italic">
                    {message.body}
                  </p>
                )}
                {!isMine && message.translatedBody && !showOriginalAlways && (
                  <button
                    type="button"
                    onClick={() => toggleOriginal(message.id)}
                    className="mt-1 block text-xs text-gray-400 underline hover:text-gray-600"
                  >
                    {isShowingOriginal ? 'Ver traducción' : 'Ver original'}
                  </button>
                )}
              </div>
            </div>
          )
        })}
        {historyError && (
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-800">
            No pudimos cargar los mensajes anteriores.{' '}
            <button
              type="button"
              onClick={() => {
                setHistoryError(false)
                fetchMessages(matchId).catch(() => setHistoryError(true))
              }}
              className="font-semibold underline"
            >
              Reintentar
            </button>
          </div>
        )}
        {isOtherTyping && <p className="text-xs text-gray-400">Escribiendo...</p>}
        <div ref={bottomRef} />
      </div>

      {sendError && <p className="px-3 pb-1 text-xs text-red-500">{sendError}</p>}
      <form onSubmit={handleSend} className="flex gap-2 border-t border-gray-200 p-3">
        <input
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            getSocket(accessToken)?.emit('typing', { matchId })
          }}
          placeholder="Escribe un mensaje..."
          className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-full bg-brand-500 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-600"
        >
          Enviar
        </button>
      </form>
    </div>
  )
}
