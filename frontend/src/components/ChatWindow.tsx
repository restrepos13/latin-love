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
// Si el ack de socket.io no llega en este tiempo (desconexión, servidor
// caído), se avisa en vez de dejar el mensaje "enviando..." para siempre.
const SEND_ACK_TIMEOUT_MS = 8000

export function ChatWindow({ matchId, otherUserId, showOriginalAlways = false, initialDraft = '' }: ChatWindowProps) {
  const accessToken = useAuthStore((state) => state.accessToken)
  const messages = useChatStore((state) => state.messagesByMatch[matchId] ?? EMPTY_MESSAGES)
  const isOtherTyping = useChatStore((state) => state.typingByMatch[matchId] ?? false)
  const olderCursor = useChatStore((state) => state.cursorByMatch[matchId])
  const fetchMessages = useChatStore((state) => state.fetchMessages)
  const fetchOlderMessages = useChatStore((state) => state.fetchOlderMessages)
  const addMessage = useChatStore((state) => state.addMessage)
  const setTyping = useChatStore((state) => state.setTyping)
  const markRead = useChatStore((state) => state.markRead)
  const [draft, setDraft] = useState(initialDraft)
  const [sendError, setSendError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [showingOriginal, setShowingOriginal] = useState<Set<string>>(new Set())
  const [historyError, setHistoryError] = useState(false)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [isConnected, setIsConnected] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  // Distingue "llegó un mensaje nuevo abajo" (sí hace scroll) de "se cargó
  // historial viejo arriba" (no debe saltar al fondo) — ambos cambian
  // messages.length igual, así que sin esto el segundo caso se veía como el
  // primero y arruinaba la posición que se acababa de restaurar.
  const skipNextAutoScrollRef = useRef(false)
  const wasDisconnectedRef = useRef(false)
  const sendTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Antes se emitía 'typing' en cada tecla — el otro lado solo necesita
  // saber "está escribiendo" cada tanto, no en cada pulsación.
  const lastTypingEmitRef = useRef(0)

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

  async function handleLoadOlder() {
    const container = scrollContainerRef.current
    const prevScrollHeight = container?.scrollHeight ?? 0
    setIsLoadingOlder(true)
    skipNextAutoScrollRef.current = true
    try {
      await fetchOlderMessages(matchId)
      // Un frame después, para medir el alto ya con los mensajes nuevos
      // pintados — así el punto donde la persona estaba leyendo se queda en
      // el mismo lugar de la pantalla en vez de saltar al fondo.
      requestAnimationFrame(() => {
        if (container) container.scrollTop = container.scrollHeight - prevScrollHeight
      })
    } finally {
      setIsLoadingOlder(false)
    }
  }

  useEffect(() => {
    const socket = getSocket(accessToken)
    if (!socket) return

    function handleMessage(message: ChatMessage) {
      if (message.matchId !== matchId) return
      addMessage(message)
      if (message.senderId === otherUserId) {
        socket?.emit('read', { matchId })
        // El mensaje ya llegó — no tiene sentido seguir mostrando
        // "Escribiendo..." debajo de él hasta que el timeout de 3s expire
        // por su cuenta.
        setTyping(matchId, false)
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

    // El socket ya se reconecta solo (comportamiento por defecto de
    // socket.io-client) — lo que faltaba era que el chat se enterara: sin
    // esto, un mensaje que llega mientras el teléfono está sin señal solo
    // aparecía si se salía y se volvía a entrar a la conversación, o con un
    // F5 entero.
    function handleConnect() {
      setIsConnected(true)
      if (wasDisconnectedRef.current) {
        wasDisconnectedRef.current = false
        fetchMessages(matchId).catch(() => setHistoryError(true))
      }
    }

    function handleDisconnect() {
      setIsConnected(false)
      wasDisconnectedRef.current = true
    }

    setIsConnected(socket.connected)

    socket.on('message:new', handleMessage)
    socket.on('typing', handleTyping)
    socket.on('read', handleRead)
    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.emit('read', { matchId })

    return () => {
      socket.off('message:new', handleMessage)
      socket.off('typing', handleTyping)
      socket.off('read', handleRead)
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
    }
  }, [accessToken, matchId, otherUserId, addMessage, setTyping, markRead, fetchMessages])

  useEffect(() => {
    if (skipNextAutoScrollRef.current) {
      skipNextAutoScrollRef.current = false
      return
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  useEffect(() => {
    return () => window.clearTimeout(sendTimeoutRef.current)
  }, [])

  function handleSend(event: FormEvent) {
    event.preventDefault()
    const body = draft.trim()
    if (!body) return
    setSendError(null)
    setIsSending(true)
    window.clearTimeout(sendTimeoutRef.current)
    sendTimeoutRef.current = setTimeout(() => {
      setIsSending(false)
      setSendError('No se pudo confirmar el envío — revisa tu conexión. El mensaje sigue en el cuadro de texto.')
    }, SEND_ACK_TIMEOUT_MS)

    getSocket(accessToken)?.emit(
      'message:send',
      { matchId, body },
      (response: { ok: boolean; reason?: string }) => {
        window.clearTimeout(sendTimeoutRef.current)
        setIsSending(false)
        if (response?.ok) {
          setDraft('')
        } else if (response?.reason === 'phone_number' || response?.reason === 'banned_word') {
          setSendError('No se permite compartir números de teléfono ni otras apps de mensajería.')
        } else if (response?.reason === 'too_long') {
          setSendError('Ese mensaje es demasiado largo.')
        } else if (response?.reason === 'rate_limited') {
          setSendError('Estás enviando mensajes muy rápido — espera unos segundos.')
        } else {
          setSendError('No se pudo enviar el mensaje.')
        }
      },
    )
  }

  return (
    <div className="flex h-full flex-col">
      {!isConnected && (
        <p className="bg-amber-50 px-3 py-1.5 text-center text-xs font-medium text-amber-800">
          Reconectando...
        </p>
      )}
      <div ref={scrollContainerRef} className="flex-1 space-y-2 overflow-y-auto p-4">
        {olderCursor && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              disabled={isLoadingOlder}
              onClick={handleLoadOlder}
              className="rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-500 hover:bg-gray-50 disabled:opacity-50"
            >
              {isLoadingOlder ? 'Cargando...' : 'Cargar mensajes anteriores'}
            </button>
          </div>
        )}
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
            const now = Date.now()
            if (now - lastTypingEmitRef.current > 2000) {
              lastTypingEmitRef.current = now
              getSocket(accessToken)?.emit('typing', { matchId })
            }
          }}
          placeholder="Escribe un mensaje..."
          maxLength={2000}
          className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isSending}
          className="rounded-full bg-brand-500 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
        >
          {isSending ? 'Enviando...' : 'Enviar'}
        </button>
      </form>
    </div>
  )
}
