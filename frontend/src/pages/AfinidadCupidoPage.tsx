import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { formatLocationLabel } from '../lib/location'
import { tagColorClass, tagEmoji } from '../lib/interestStyles'
import { useToastStore } from '../stores/toastStore'
import type {
  CupidoAffinityQuizInput,
  CupidoIdealWeekend,
  CupidoPartnerValue,
  CupidoRecommendationCard,
  CupidoRecommendationPhoto,
  CupidoRecommendationsResponse,
  CupidoSeekingType,
  CupidoWantsKids,
  SwipeResult,
} from '../types'

interface QuizOption<T extends string> {
  value: T
  labelKey: string
}

interface QuizQuestion<T extends string> {
  key: keyof CupidoAffinityQuizInput
  questionKey: string
  options: QuizOption<T>[]
}

const QUESTIONS: [
  QuizQuestion<CupidoSeekingType>,
  QuizQuestion<CupidoIdealWeekend>,
  QuizQuestion<CupidoPartnerValue>,
  QuizQuestion<CupidoWantsKids>,
] = [
  {
    key: 'seekingType',
    questionKey: 'afinidadCupido.questions.seekingType.question',
    options: [
      { value: 'seria', labelKey: 'afinidadCupido.questions.seekingType.options.seria' },
      { value: 'casual', labelKey: 'afinidadCupido.questions.seekingType.options.casual' },
      { value: 'amistad', labelKey: 'afinidadCupido.questions.seekingType.options.amistad' },
    ],
  },
  {
    key: 'idealWeekend',
    questionKey: 'afinidadCupido.questions.idealWeekend.question',
    options: [
      { value: 'aventura', labelKey: 'afinidadCupido.questions.idealWeekend.options.aventura' },
      { value: 'cena', labelKey: 'afinidadCupido.questions.idealWeekend.options.cena' },
      { value: 'casa', labelKey: 'afinidadCupido.questions.idealWeekend.options.casa' },
    ],
  },
  {
    key: 'partnerValue',
    questionKey: 'afinidadCupido.questions.partnerValue.question',
    options: [
      { value: 'lealtad', labelKey: 'afinidadCupido.questions.partnerValue.options.lealtad' },
      { value: 'humor', labelKey: 'afinidadCupido.questions.partnerValue.options.humor' },
      { value: 'ambicion', labelKey: 'afinidadCupido.questions.partnerValue.options.ambicion' },
    ],
  },
  {
    key: 'wantsKids',
    questionKey: 'afinidadCupido.questions.wantsKids.question',
    options: [
      { value: 'si', labelKey: 'afinidadCupido.questions.wantsKids.options.si' },
      { value: 'no', labelKey: 'afinidadCupido.questions.wantsKids.options.no' },
      { value: 'quizas', labelKey: 'afinidadCupido.questions.wantsKids.options.quizas' },
    ],
  },
]

type Phase = 'quiz' | 'loading' | 'result' | 'error'

function labelFor(index: number, value: string): string {
  const question = QUESTIONS[index]
  return question.options.find((option) => option.value === value)?.labelKey ?? value
}

function primaryPhotoUrl(photos: CupidoRecommendationPhoto[]): string | null {
  if (photos.length === 0) return null
  const primary = photos.find((photo) => photo.isPrimary)
  if (primary) return primary.url
  return [...photos].sort((a, b) => a.order - b.order)[0]?.url ?? null
}

function overallAffinity(items: CupidoRecommendationCard[]): number {
  if (items.length === 0) return 0
  const featured = items.find((item) => item.isFeatured)
  if (featured) return featured.affinityPercent
  return Math.max(...items.map((item) => item.affinityPercent))
}

function affinityBadgeLabelKey(percent: number): string {
  if (percent >= 85) return 'afinidadCupido.results.badge.veryHigh'
  if (percent >= 65) return 'afinidadCupido.results.badge.high'
  if (percent >= 40) return 'afinidadCupido.results.badge.medium'
  return 'afinidadCupido.results.badge.low'
}

export function AfinidadCupidoPage() {
  const { t } = useTranslation('settingsHub')
  const pushToast = useToastStore((state) => state.push)

  const [phase, setPhase] = useState<Phase>('quiz')
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Partial<CupidoAffinityQuizInput>>({})
  const [recommendations, setRecommendations] = useState<CupidoRecommendationsResponse | null>(null)

  async function submitQuiz(finalAnswers: CupidoAffinityQuizInput) {
    setPhase('loading')
    try {
      await api.post('/profile/cupido-affinity', finalAnswers)
      const { data } = await api.get<CupidoRecommendationsResponse>('/discovery/cupido-recommendations')
      setRecommendations(data)
      setPhase('result')
    } catch {
      setPhase('error')
    }
  }

  function handleSelect(value: string) {
    const question = QUESTIONS[currentIndex]
    const nextAnswers: Partial<CupidoAffinityQuizInput> = { ...answers, [question.key]: value }
    setAnswers(nextAnswers)

    if (currentIndex < QUESTIONS.length - 1) {
      setCurrentIndex(currentIndex + 1)
    } else {
      submitQuiz(nextAnswers as CupidoAffinityQuizInput)
    }
  }

  function handleRetry() {
    setCurrentIndex(0)
    setAnswers({})
    setPhase('quiz')
  }

  // Igual que LikesPage.handleAction: la tarjeta se quita de la vista antes
  // de que responda el servidor — si la llamada falla, reaparece sola en el
  // próximo refresh en vez de dejar un estado a medias que hay que revertir.
  function removeCard(cardId: string) {
    setRecommendations((current) =>
      current ? { ...current, items: current.items.filter((item) => item.id !== cardId) } : current,
    )
  }

  async function handleLike(card: CupidoRecommendationCard) {
    removeCard(card.id)
    try {
      const { data } = await api.post<SwipeResult>('/swipes', { toUserId: card.id, action: 'LIKE' })
      if (data.matched) {
        pushToast({ title: t('afinidadCupido.toasts.matched.title'), body: t('afinidadCupido.toasts.matched.body', { name: card.name }) })
      } else {
        pushToast({ title: t('afinidadCupido.toasts.liked.title'), body: t('afinidadCupido.toasts.liked.body', { name: card.name }) })
      }
    } catch {
      pushToast({ title: t('afinidadCupido.toasts.likeFailed.title'), body: t('afinidadCupido.toasts.likeFailed.body') })
    }
  }

  async function handleReject(card: CupidoRecommendationCard) {
    removeCard(card.id)
    try {
      await api.post<SwipeResult>('/swipes', { toUserId: card.id, action: 'PASS' })
    } catch {
      pushToast({ title: t('afinidadCupido.toasts.rejectFailed.title'), body: t('afinidadCupido.toasts.rejectFailed.body') })
    }
  }

  const question = QUESTIONS[currentIndex]
  const progressPercent = (currentIndex / QUESTIONS.length) * 100

  return (
    <AppShell>
      <main className="mx-auto max-w-3xl p-6">
        <div className="flex items-center gap-4">
          <Link
            to="/advanced-features"
            aria-label={t('afinidadCupido.back')}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            <span className="inline-block rtl:rotate-180">←</span>
          </Link>
          <h1 className="text-3xl font-extrabold text-gray-900">{t('afinidadCupido.title')}</h1>
        </div>

        {(phase === 'quiz' || phase === 'loading') && (
          <div className="mt-8 rounded-2xl bg-white p-8 shadow-sm">
            <p className="text-sm font-semibold text-gray-400">
              {t('afinidadCupido.questionProgress', { current: currentIndex + 1, total: QUESTIONS.length })}
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-brand-600 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <h2 className="mt-6 text-xl font-extrabold text-gray-900">{t(question.questionKey)}</h2>

            <div className="mt-6 flex flex-col gap-3">
              {question.options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={phase === 'loading'}
                  onClick={() => handleSelect(option.value)}
                  className="w-full rounded-xl border border-gray-200 px-5 py-3 text-start text-sm font-semibold text-gray-700 transition hover:border-brand-500 hover:bg-brand-50 disabled:opacity-50"
                >
                  {t(option.labelKey)}
                </button>
              ))}
            </div>

            {phase === 'loading' && <p className="mt-6 text-sm text-gray-500">{t('afinidadCupido.calculating')}</p>}
          </div>
        )}

        {phase === 'error' && (
          <div className="mt-8 rounded-2xl bg-white p-8 text-center shadow-sm">
            <p className="text-gray-600">{t('afinidadCupido.errors.calculationFailed')}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-4 rounded-full bg-brand-600 px-6 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {t('afinidadCupido.retry')}
            </button>
          </div>
        )}

        {phase === 'result' && recommendations && (
          <div className="mt-8">
            <div className="flex flex-col items-center rounded-2xl bg-white p-8 text-center shadow-sm">
              <div className="flex h-28 w-28 items-center justify-center rounded-full border-8 border-brand-500 text-3xl font-extrabold text-brand-600">
                {overallAffinity(recommendations.items)}%
              </div>
              <h2 className="mt-4 text-2xl font-extrabold text-gray-900">{t('afinidadCupido.results.heading')}</h2>
              <p className="mt-2 max-w-md text-sm text-gray-500">{t('afinidadCupido.results.description')}</p>

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {QUESTIONS.map((_, index) => {
                  const value = answers[QUESTIONS[index].key]
                  if (!value) return null
                  return (
                    <span
                      key={QUESTIONS[index].key}
                      className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600"
                    >
                      {t(labelFor(index, value))}
                    </span>
                  )
                })}
              </div>
            </div>

            {recommendations.items.length === 0 ? (
              <p className="mt-6 text-center text-gray-500">{t('afinidadCupido.results.noRecommendations')}</p>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recommendations.items.map((card) => {
                  const photoUrl = primaryPhotoUrl(card.photos)
                  return (
                    <div
                      key={card.id}
                      className="overflow-hidden rounded-2xl bg-white shadow-sm"
                    >
                      <div className="relative aspect-[4/5] w-full bg-gray-100">
                        {photoUrl ? (
                          <img src={photoUrl} alt={card.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-gray-400">{t('afinidadCupido.results.noPhoto')}</div>
                        )}
                        <span className="absolute top-3 left-3 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">
                          {t(affinityBadgeLabelKey(card.affinityPercent))}
                        </span>
                        {card.isFeatured && (
                          <span className="absolute top-3 right-3 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-white">
                            {t('afinidadCupido.results.featured')}
                          </span>
                        )}
                      </div>

                      <div className="p-4">
                        <p className="font-bold text-gray-900">
                          {card.name}, {card.age}
                        </p>
                        <p className="text-sm text-gray-500">{formatLocationLabel(card.country, card.city)}</p>

                        {card.sharedInterests.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {card.sharedInterests.map((tag) => (
                              <span
                                key={tag}
                                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-white ${tagColorClass(tag)}`}
                              >
                                <span aria-hidden>{tagEmoji(tag)}</span>
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="mt-4 flex justify-center gap-4">
                          <button
                            type="button"
                            onClick={() => handleReject(card)}
                            className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-xl text-gray-500 hover:bg-gray-200"
                            aria-label={t('afinidadCupido.results.reject')}
                          >
                            ✕
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLike(card)}
                            className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-600 text-xl text-white hover:bg-brand-700"
                            aria-label={t('afinidadCupido.results.like')}
                          >
                            ❤️
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </AppShell>
  )
}
