import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isAxiosError } from 'axios'
import { AppShell } from '../components/AppShell'
import { PhotoPlaceholder } from '../components/PhotoPlaceholder'
import { api } from '../lib/api'
import { getSocket } from '../lib/socket'
import { useAuthStore } from '../stores/authStore'
import { useToastStore } from '../stores/toastStore'
import { formatLocationLabel } from '../lib/location'
import { formatSmartTime } from '../lib/time'
import type { CommunityComment, CommunityQuestion, CommunityQuestionsResponse, Profile } from '../types'

export function CommunityPage() {
  const { t } = useTranslation('community')
  const accessToken = useAuthStore((state) => state.accessToken)
  const pushToast = useToastStore((state) => state.push)
  const [questions, setQuestions] = useState<CommunityQuestion[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(1)

  const [myAvatar, setMyAvatar] = useState<string | null>(null)

  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const [questionDraft, setQuestionDraft] = useState('')
  const [answerDraft, setAnswerDraft] = useState('')
  const [isPublishing, setIsPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  const [openMenuId, setOpenMenuId] = useState<string | null>(null)

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [comments, setComments] = useState<Record<string, CommunityComment[]>>({})
  const [loadingThreadIds, setLoadingThreadIds] = useState<Set<string>>(new Set())
  const [errorThreadIds, setErrorThreadIds] = useState<Set<string>>(new Set())
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})

  function requestFailedToast(err: unknown, fallbackKey: string) {
    const message = isAxiosError(err) ? err.response?.data?.message : undefined
    pushToast({ title: message ?? t(fallbackKey) })
  }

  function load(targetPage: number) {
    setIsLoading(true)
    setLoadError(false)
    api
      .get<CommunityQuestionsResponse>('/community/questions', { params: { page: targetPage } })
      .then((res) => {
        setQuestions((current) => (targetPage === 1 ? res.data.items : [...current, ...res.data.items]))
        setHasMore(res.data.hasMore)
        setPage(targetPage)
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load(1)
  }, [])

  useEffect(() => {
    api
      .get<Profile | null>('/profile/me')
      .then((res) => {
        const profile = res.data
        if (!profile) return
        const primary = profile.photos.find((photo) => photo.isPrimary) ?? profile.photos[0]
        setMyAvatar(primary?.url ?? null)
      })
      .catch(() => {})
  }, [])

  // El conteo de likes es público (cualquiera con la pantalla abierta debe
  // verlo subir/bajar), no solo de quien hizo clic — sin esto, antes había
  // que recargar la página para ver el like de otra persona. "likedByMe" no
  // viaja acá a propósito: es por espectador, cada cliente ya actualiza el
  // suyo directo desde la respuesta de su propio POST (ver toggleLike).
  useEffect(() => {
    const socket = getSocket(accessToken)
    if (!socket) return

    function handleLike({ questionId, likeCount }: { questionId: string; likeCount: number }) {
      setQuestions((current) =>
        current.map((item) => (item.id === questionId ? { ...item, likeCount } : item)),
      )
    }

    socket.on('community:like', handleLike)
    return () => {
      socket.off('community:like', handleLike)
    }
  }, [accessToken])

  function cancelComposer() {
    setIsComposerOpen(false)
    setQuestionDraft('')
    setAnswerDraft('')
  }

  async function publish() {
    if (!questionDraft.trim() || !answerDraft.trim()) return
    setIsPublishing(true)
    setPublishError(null)
    try {
      const { data } = await api.post<CommunityQuestion>('/community/questions', {
        question: questionDraft.trim(),
        answer: answerDraft.trim(),
      })
      setQuestions((current) => [data, ...current])
      cancelComposer()
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setPublishError(message ?? t('errors.publishFailed'))
    } finally {
      setIsPublishing(false)
    }
  }

  async function deleteQuestion(id: string) {
    setOpenMenuId(null)
    try {
      await api.delete(`/community/questions/${id}`)
      setQuestions((current) => current.filter((item) => item.id !== id))
    } catch (err) {
      requestFailedToast(err, 'errors.deleteFailed')
    }
  }

  async function toggleLike(question: CommunityQuestion) {
    try {
      const { data } = await api.post<{ liked: boolean; likeCount: number }>(
        `/community/questions/${question.id}/like`,
      )
      setQuestions((current) =>
        current.map((item) =>
          item.id === question.id ? { ...item, likedByMe: data.liked, likeCount: data.likeCount } : item,
        ),
      )
    } catch (err) {
      requestFailedToast(err, 'errors.likeFailed')
    }
  }

  async function toggleSave(question: CommunityQuestion) {
    try {
      const { data } = await api.post<{ saved: boolean }>(`/community/questions/${question.id}/save`)
      setQuestions((current) =>
        current.map((item) => (item.id === question.id ? { ...item, savedByMe: data.saved } : item)),
      )
    } catch (err) {
      requestFailedToast(err, 'errors.saveFailed')
    }
  }

  async function toggleComments(question: CommunityQuestion) {
    if (expandedId === question.id) {
      setExpandedId(null)
      return
    }
    setExpandedId(question.id)
    if (comments[question.id]) return

    setLoadingThreadIds((current) => new Set(current).add(question.id))
    setErrorThreadIds((current) => {
      if (!current.has(question.id)) return current
      const next = new Set(current)
      next.delete(question.id)
      return next
    })
    try {
      const { data } = await api.get<{ items: CommunityComment[] }>(
        `/community/questions/${question.id}/comments`,
      )
      setComments((current) => ({ ...current, [question.id]: data.items }))
    } catch {
      setErrorThreadIds((current) => new Set(current).add(question.id))
    } finally {
      setLoadingThreadIds((current) => {
        const next = new Set(current)
        next.delete(question.id)
        return next
      })
    }
  }

  async function submitReply(questionId: string) {
    const body = (replyDrafts[questionId] ?? '').trim()
    if (!body) return
    try {
      const { data } = await api.post<CommunityComment>(`/community/questions/${questionId}/comments`, { body })
      setComments((current) => ({ ...current, [questionId]: [...(current[questionId] ?? []), data] }))
      setQuestions((current) =>
        current.map((item) => (item.id === questionId ? { ...item, commentCount: item.commentCount + 1 } : item)),
      )
      setReplyDrafts((current) => ({ ...current, [questionId]: '' }))
    } catch (err) {
      requestFailedToast(err, 'errors.replyFailed')
    }
  }

  async function deleteComment(questionId: string, commentId: string) {
    try {
      await api.delete(`/community/comments/${commentId}`)
      setComments((current) => ({
        ...current,
        [questionId]: (current[questionId] ?? []).filter((comment) => comment.id !== commentId),
      }))
      setQuestions((current) =>
        current.map((item) =>
          item.id === questionId ? { ...item, commentCount: Math.max(0, item.commentCount - 1) } : item,
        ),
      )
    } catch (err) {
      requestFailedToast(err, 'errors.commentDeleteFailed')
    }
  }

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        <h1 className="text-2xl font-extrabold text-gray-900">{t('title')}</h1>

        <div className="mt-4 rounded-xl bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
              {myAvatar ? (
                <img src={myAvatar} alt={t('you')} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : (
                <PhotoPlaceholder tone="brand" className="h-full w-full" />
              )}
            </div>
            {isComposerOpen ? (
              <p className="flex-1 text-sm font-semibold text-gray-700">{t('composer.newPost')}</p>
            ) : (
              <input
                type="text"
                readOnly
                onFocus={() => setIsComposerOpen(true)}
                onClick={() => setIsComposerOpen(true)}
                placeholder={t('composer.placeholder')}
                className="flex-1 cursor-pointer rounded-full bg-gray-100 px-4 py-2 text-sm text-gray-500 focus:outline-none"
              />
            )}
          </div>

          {isComposerOpen && (
            <div className="mt-3 flex flex-col gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-500">{t('composer.questionLabel')}</label>
                <input
                  type="text"
                  autoFocus
                  value={questionDraft}
                  onChange={(event) => setQuestionDraft(event.target.value)}
                  maxLength={200}
                  placeholder={t('composer.questionPlaceholder')}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:border-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">{t('composer.answerLabel')}</label>
                <textarea
                  value={answerDraft}
                  onChange={(event) => setAnswerDraft(event.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder={t('composer.answerPlaceholder')}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:border-brand-500 focus:outline-none"
                />
              </div>
              {publishError && <p className="text-sm text-red-500">{publishError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelComposer}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-500 hover:bg-gray-100"
                >
                  {t('composer.cancel')}
                </button>
                <button
                  type="button"
                  onClick={publish}
                  disabled={isPublishing || !questionDraft.trim() || !answerDraft.trim()}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {isPublishing ? t('composer.publishing') : t('composer.publish')}
                </button>
              </div>
            </div>
          )}
        </div>

        {isLoading && page === 1 && <p className="mt-4 text-gray-500">{t('loading')}</p>}
        {!isLoading && loadError && (
          <div className="mt-4 flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{t('errors.loadFailed')}</span>
            <button type="button" onClick={() => load(1)} className="font-semibold underline">
              {t('errors.retry')}
            </button>
          </div>
        )}
        {!isLoading && !loadError && questions.length === 0 && (
          <p className="mt-4 text-gray-500">{t('emptyState')}</p>
        )}

        <div className="mt-4 flex flex-col gap-3">
          {questions.map((item) => {
            const isExpanded = expandedId === item.id
            const threadComments = comments[item.id] ?? []
            const isLoadingThread = loadingThreadIds.has(item.id)
            const locationLabel = formatLocationLabel(item.author.country, item.author.city)

            return (
              <div key={item.id} className="rounded-xl bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative shrink-0">
                      {item.author.photoUrl ? (
                        <img
                          src={item.author.photoUrl}
                          alt={item.author.name}
                          loading="lazy"
                          decoding="async"
                          className="h-10 w-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-200 text-gray-400">
                          ?
                        </div>
                      )}
                      {item.author.isOnline && (
                        <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-gray-900">{item.author.name}</p>
                      {locationLabel && <p className="truncate text-xs text-gray-500">{locationLabel}</p>}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-gray-400">{formatSmartTime(item.createdAt)}</span>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setOpenMenuId((current) => (current === item.id ? null : item.id))}
                        className="px-2 text-gray-400 hover:text-gray-600"
                        aria-label={t('post.moreOptions')}
                      >
                        ⋮
                      </button>
                      {openMenuId === item.id && (
                        <div className="absolute right-0 z-10 mt-1 w-36 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                          {item.isMine ? (
                            <button
                              type="button"
                              onClick={() => deleteQuestion(item.id)}
                              className="block w-full px-4 py-2 text-start text-sm text-red-600 hover:bg-gray-50"
                            >
                              {t('actions.delete')}
                            </button>
                          ) : (
                            <p className="px-4 py-2 text-sm text-gray-400">{t('post.noOptions')}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <p className="mt-3 font-bold text-gray-900">{item.question}</p>
                <p className="mt-1 text-sm text-gray-700">{item.answer}</p>

                <div className="mt-3 flex items-center gap-4 border-t border-gray-100 pt-3">
                  <button
                    type="button"
                    onClick={() => toggleLike(item)}
                    className={`flex items-center gap-1 text-sm font-medium ${
                      item.likedByMe ? 'text-rose-600' : 'text-gray-500 hover:text-rose-600'
                    }`}
                  >
                    <span aria-hidden>{item.likedByMe ? '❤️' : '🤍'}</span>
                    {item.likeCount}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleComments(item)}
                    className="flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-brand-600"
                  >
                    <span aria-hidden>💬</span>
                    {item.commentCount}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSave(item)}
                    className={`ml-auto flex items-center gap-1 text-sm font-medium ${
                      item.savedByMe ? 'text-amber-500' : 'text-gray-500 hover:text-amber-500'
                    }`}
                  >
                    <span aria-hidden>⭐</span>
                    {t('post.save')}
                  </button>
                </div>

                {isExpanded && (
                  <div className="mt-3 border-t border-gray-100 pt-3">
                    {isLoadingThread && <p className="text-sm text-gray-400">{t('comments.loading')}</p>}
                    {!isLoadingThread && errorThreadIds.has(item.id) && (
                      <p className="text-sm text-red-500">{t('errors.commentsLoadFailed')}</p>
                    )}
                    {!isLoadingThread && !errorThreadIds.has(item.id) && threadComments.length === 0 && (
                      <p className="text-sm text-gray-400">{t('comments.empty')}</p>
                    )}

                    <div className="flex flex-col gap-2">
                      {threadComments.map((comment) => (
                        <div key={comment.id} className="flex items-start gap-2">
                          <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full">
                            {comment.author.photoUrl ? (
                              <img
                                src={comment.author.photoUrl}
                                alt={comment.author.name}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center rounded-full bg-gray-200 text-xs text-gray-400">
                                ?
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 rounded-lg bg-gray-50 px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-gray-800">{comment.author.name}</p>
                              {comment.isMine && (
                                <button
                                  type="button"
                                  onClick={() => deleteComment(item.id, comment.id)}
                                  className="text-xs text-gray-400 hover:text-red-600"
                                >
                                  {t('actions.delete')}
                                </button>
                              )}
                            </div>
                            <p className="text-sm text-gray-700">{comment.body}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={replyDrafts[item.id] ?? ''}
                        onChange={(event) =>
                          setReplyDrafts((current) => ({ ...current, [item.id]: event.target.value }))
                        }
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') submitReply(item.id)
                        }}
                        maxLength={500}
                        placeholder={t('comments.replyPlaceholder')}
                        className="flex-1 rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-800 focus:border-brand-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => submitReply(item.id)}
                        disabled={!(replyDrafts[item.id] ?? '').trim()}
                        className="rounded-full bg-brand-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                      >
                        {t('comments.send')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {hasMore && (
          <button
            type="button"
            onClick={() => load(page + 1)}
            disabled={isLoading}
            className="mt-4 w-full rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200 disabled:opacity-60"
          >
            {isLoading ? t('loading') : t('pagination.loadMore')}
          </button>
        )}
      </main>
    </AppShell>
  )
}
