import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { isAxiosError } from 'axios'
import { AppShell } from '../components/AppShell'
import { ChatWindow } from '../components/ChatWindow'
import { ReportModal } from '../components/ReportModal'
import { PhotoPlaceholder } from '../components/PhotoPlaceholder'
import { api } from '../lib/api'
import { getSocket } from '../lib/socket'
import { useAuthStore } from '../stores/authStore'
import { useToastStore } from '../stores/toastStore'
import { formatSmartTime } from '../lib/time'
import { formatLocationLabel } from '../lib/location'
import { LANGUAGES } from '../lib/languages'
import type { ChatMessage, Match, Profile } from '../types'
import type { TFunction } from 'i18next'

function languageBadge(code: string | null, t: TFunction) {
  if (!code) return null
  const language = LANGUAGES.find((l) => l.code === code)
  return language ? `${language.flag} ${t(`common:languageNames.${code}`)}` : null
}

// El mensaje se traduce al idioma del DESTINATARIO original y queda guardado
// así en el registro — si el que mira la lista es quien lo escribió,
// `translatedBody` está en el idioma de la otra persona, no en el suyo.
// Mismo criterio que ChatWindow.tsx para la burbuja abierta.
function lastMessagePreview(match: Match): string | null {
  if (!match.lastMessage) return null
  const isMine = match.lastMessage.senderId !== match.otherUser.id
  return isMine || !match.lastMessage.translatedBody ? match.lastMessage.body : match.lastMessage.translatedBody
}

// Encabezado + ventana de la conversación activa. En escritorio vive en la
// columna derecha junto a la lista; en móvil ocupa toda la pantalla (la lista
// se esconde con CSS, no se desmonta, así el socket de abajo no se reconecta
// al volver atrás).
function ConversationPane({
  match,
  showOriginalAlways,
  onBlocked,
  initialDraft,
}: {
  match: Match
  showOriginalAlways: boolean
  onBlocked: () => void
  initialDraft?: string
}) {
  const { t } = useTranslation('matches')
  const navigate = useNavigate()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isReportOpen, setIsReportOpen] = useState(false)

  const pushToast = useToastStore((state) => state.push)

  async function handleBlock() {
    if (!window.confirm(t('header.confirmBlock', { name: match.otherUser.name }))) return
    try {
      await api.post('/blocks', { blockedUserId: match.otherUser.id })
      onBlocked()
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: message ?? t('errors.blockFailed') })
    }
  }

  const locationLabel = formatLocationLabel(match.otherUser.country, match.otherUser.city)
  const otherLanguageBadge = languageBadge(match.otherUser.primaryLanguage, t)

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-3">
        <button
          type="button"
          onClick={() => navigate('/matches')}
          className="text-gray-400 lg:hidden"
          aria-label={t('header.back')}
        >
          <span className="inline-block rtl:rotate-180">←</span>
        </button>

        <Link to={`/discover/${match.otherUser.id}`} className="relative shrink-0" aria-label={t('header.viewProfile', { name: match.otherUser.name })}>
          {match.otherUser.photoUrl ? (
            <img
              src={match.otherUser.photoUrl}
              alt={match.otherUser.name}
              loading="lazy"
              decoding="async"
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            <PhotoPlaceholder tone="rose" className="h-10 w-10 rounded-full" />
          )}
          {match.otherUser.isOnline && (
            <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-400" />
          )}
        </Link>

        <Link to={`/discover/${match.otherUser.id}`} className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold text-gray-900">{match.otherUser.name}</p>
            {match.status === 'PENDING' && (
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                {t('pendingBadge')}
              </span>
            )}
          </div>
          {locationLabel && <p className="truncate text-xs text-gray-500">{locationLabel}</p>}
        </Link>

        {otherLanguageBadge && (
          <span className="hidden shrink-0 items-center gap-1 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 sm:flex">
            {otherLanguageBadge}
          </span>
        )}

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsMenuOpen((open) => !open)}
            className="px-2 text-gray-400 hover:text-gray-600"
            aria-label={t('header.moreOptions')}
          >
            ⋮
          </button>
          {isMenuOpen && (
            <div className="absolute right-0 z-10 mt-1 w-40 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false)
                  setIsReportOpen(true)
                }}
                className="block w-full px-4 py-2 text-start text-sm text-gray-700 hover:bg-gray-50"
              >
                {t('header.report')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false)
                  handleBlock()
                }}
                className="block w-full px-4 py-2 text-start text-sm text-red-600 hover:bg-gray-50"
              >
                {t('header.block')}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <ChatWindow
          matchId={match.id}
          otherUserId={match.otherUser.id}
          showOriginalAlways={showOriginalAlways}
          initialDraft={initialDraft}
        />
      </div>

      <AnimatePresence>
        {isReportOpen && (
          <ReportModal
            targetUserId={match.otherUser.id}
            targetName={match.otherUser.name}
            onClose={() => setIsReportOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function EmptyConversationState() {
  const { t } = useTranslation('matches')
  return (
    <div className="hidden h-full flex-col items-center justify-center gap-2 text-center text-gray-400 lg:flex">
      <span className="text-4xl">💬</span>
      <p className="font-medium text-gray-500">{t('emptyState.title')}</p>
      <p className="max-w-xs text-sm">{t('emptyState.subtitle')}</p>
    </div>
  )
}

export function MatchesPage() {
  const { t } = useTranslation('matches')
  const { matchId } = useParams<{ matchId?: string }>()
  // Un tip de Cupido IA puede llegar acá con un mensaje ya escrito (ver
  // CupidoIaPage.tsx) — viaja por state de navegación, no por la URL, para
  // no dejarlo pegado en el historial del navegador si la persona recarga.
  const location = useLocation()
  const initialDraft = (location.state as { draftMessage?: string } | null)?.draftMessage
  const [matches, setMatches] = useState<Match[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [showOriginalAlways, setShowOriginalAlways] = useState(false)
  const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(true)
  const accessToken = useAuthStore((state) => state.accessToken)

  function loadMatches() {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<Match[]>('/matches')
      .then((res) => setMatches(res.data))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    loadMatches()
  }, [])

  useEffect(() => {
    api
      .get<Profile>('/profile/me')
      .then((res) => {
        setShowOriginalAlways(res.data?.showOriginalAlways ?? false)
        setAutoTranslateEnabled(res.data?.autoTranslate ?? true)
      })
      .catch(() => {
        setShowOriginalAlways(false)
        setAutoTranslateEnabled(true)
      })
  }, [])

  useEffect(() => {
    const socket = getSocket(accessToken)
    if (!socket) return

    function handlePresence({ userId, isOnline }: { userId: string; isOnline: boolean }) {
      setMatches((current) =>
        current.map((match) =>
          match.otherUser.id === userId ? { ...match, otherUser: { ...match.otherUser, isOnline } } : match,
        ),
      )
    }

    // Antes esta lista solo se armaba una vez al montar — un mensaje nuevo en
    // cualquier conversación (la abierta o no) no le hacía nada: el contador
    // de no leídos no bajaba ni subía, y el orden nunca reflejaba quién
    // acababa de escribir. Con este listener, cada mensaje mueve su
    // conversación arriba y ajusta el contador según si está abierta o no —
    // ya no hace falta recargar la página para ver eso reflejado.
    function handleNewMessage(message: ChatMessage) {
      setMatches((current) => {
        const index = current.findIndex((m) => m.id === message.matchId)
        if (index === -1) return current

        const match = current[index]
        const isFromOther = message.senderId === match.otherUser.id
        const isOpenNow = message.matchId === matchId

        const updated: Match = {
          ...match,
          lastMessage: {
            body: message.body,
            createdAt: message.createdAt,
            senderId: message.senderId,
            translatedBody: message.translatedBody,
          },
          unreadCount: isOpenNow ? 0 : isFromOther ? match.unreadCount + 1 : match.unreadCount,
        }

        const next = current.slice()
        next.splice(index, 1)
        next.unshift(updated)
        return next
      })
    }

    socket.on('presence:update', handlePresence)
    socket.on('message:new', handleNewMessage)
    return () => {
      socket.off('presence:update', handlePresence)
      socket.off('message:new', handleNewMessage)
    }
  }, [accessToken, matchId])

  // Cubre el caso de abrir una conversación que YA tenía no leídos desde el
  // fetch inicial (antes de que llegara ningún mensaje nuevo) — sin esto, el
  // número seguía ahí hasta el próximo mensaje o un F5.
  useEffect(() => {
    if (!matchId) return
    setMatches((current) =>
      current.map((match) => (match.id === matchId && match.unreadCount > 0 ? { ...match, unreadCount: 0 } : match)),
    )
  }, [matchId])

  const activeMatch = matches.find((m) => m.id === matchId) ?? null

  return (
    <AppShell>
      <main className="mx-auto flex h-[calc(100dvh-9rem)] w-full max-w-6xl flex-1 flex-col p-0 sm:p-6 lg:h-screen">
        <h1 className="hidden px-4 pb-4 text-2xl font-extrabold text-gray-900 sm:px-0 lg:block">{t('title')}</h1>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-none border-gray-200 bg-white sm:rounded-xl sm:border sm:shadow-sm lg:grid-cols-[340px_1fr]">
          {/* Lista: en móvil ocupa toda la pantalla cuando no hay chat abierto, y se
              esconde (no se desmonta) cuando sí lo hay — así basta con navegar de
              vuelta a /matches para verla de nuevo, sin recargar */}
          <div
            className={`min-h-0 flex-col overflow-y-auto border-gray-200 lg:flex lg:border-r ${matchId ? 'hidden lg:flex' : 'flex'}`}
          >
            {isLoading && <p className="p-4 text-gray-500">{t('list.loading')}</p>}

            {!isLoading && loadError && (
              <div className="m-4 flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                <span>{t('errors.loadFailed')}</span>
                <button type="button" onClick={loadMatches} className="font-semibold underline">
                  {t('errors.retry')}
                </button>
              </div>
            )}

            {!isLoading && !loadError && matches.length === 0 && (
              <p className="p-4 text-gray-500">{t('list.empty')}</p>
            )}

            <ul className="divide-y divide-gray-100">
              {matches.map((match) => (
                <li key={match.id}>
                  <Link
                    to={`/matches/${match.id}`}
                    className={`flex items-center gap-3 px-4 py-3 hover:bg-brand-50 ${
                      match.id === matchId ? 'bg-brand-50' : ''
                    }`}
                  >
                    <div className="relative shrink-0">
                      {match.otherUser.photoUrl ? (
                        <img
                          src={match.otherUser.photoUrl}
                          alt={match.otherUser.name}
                          loading="lazy"
                          decoding="async"
                          className="h-12 w-12 rounded-full object-cover"
                        />
                      ) : (
                        <PhotoPlaceholder tone="rose" className="h-12 w-12 rounded-full" />
                      )}
                      {match.otherUser.isOnline && (
                        <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-semibold text-gray-800">{match.otherUser.name}</p>
                        {match.status === 'PENDING' && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                            {t('pendingBadge')}
                          </span>
                        )}
                      </div>
                      {match.lastMessage && (
                        <p className="truncate text-sm text-gray-500">{lastMessagePreview(match)}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {match.lastMessage && (
                        <span className="text-xs text-gray-400">{formatSmartTime(match.lastMessage.createdAt)}</span>
                      )}
                      {match.unreadCount > 0 && (
                        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">
                          {match.unreadCount}
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Conversación: en móvil solo se monta si hay match seleccionado
              (evita cargar ChatWindow/el socket de una conversación que no se ve);
              en escritorio siempre se monta, mostrando el estado vacío si no hay
              nada elegido todavía. */}
          <div className={`min-h-0 flex-col lg:flex ${matchId ? 'flex' : 'hidden'}`}>
            {activeMatch ? (
              <ConversationPane
                key={activeMatch.id}
                match={activeMatch}
                showOriginalAlways={showOriginalAlways}
                initialDraft={initialDraft}
                onBlocked={() => {
                  setMatches((current) => current.filter((m) => m.id !== activeMatch.id))
                }}
              />
            ) : matchId ? (
              !isLoading && <p className="p-4 text-gray-500">{t('conversationGone')}</p>
            ) : (
              <EmptyConversationState />
            )}
          </div>
        </div>

        {!autoTranslateEnabled && (
          <p className="px-4 pt-3 text-center text-xs text-gray-400 sm:px-0">
            {t('autoTranslateBanner.prefix')}{' '}
            <Link to="/idiomas" className="font-semibold text-brand-600">
              {t('autoTranslateBanner.linkText')}
            </Link>{' '}
            {t('autoTranslateBanner.suffix')}
          </p>
        )}
      </main>
    </AppShell>
  )
}
