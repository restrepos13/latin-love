import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuthStore } from '../stores/authStore'
import { useChatStore } from '../stores/chatStore'
import { getSocket } from '../lib/socket'
import type { ChatMessage } from '../types'

interface ChatWindowProps {
  matchId: string
  otherUserId: string
}

let typingTimeout: ReturnType<typeof setTimeout> | undefined
const EMPTY_MESSAGES: ChatMessage[] = []

export function ChatWindow({ matchId, otherUserId }: ChatWindowProps) {
  const accessToken = useAuthStore((state) => state.accessToken)
  const messages = useChatStore((state) => state.messagesByMatch[matchId] ?? EMPTY_MESSAGES)
  const isOtherTyping = useChatStore((state) => state.typingByMatch[matchId] ?? false)
  const fetchMessages = useChatStore((state) => state.fetchMessages)
  const addMessage = useChatStore((state) => state.addMessage)
  const setTyping = useChatStore((state) => state.setTyping)
  const markRead = useChatStore((state) => state.markRead)
  const [draft, setDraft] = useState('')
  const [sendError, setSendError] = useState<string | null>(null)
  const [showingOriginal, setShowingOriginal] = useState<Set<string>>(new Set())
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
    fetchMessages(matchId)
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
                {!isMine && message.translatedBody && (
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
