import { useState } from 'react'
import { Link } from 'react-router-dom'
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
  label: string
}

interface QuizQuestion<T extends string> {
  key: keyof CupidoAffinityQuizInput
  question: string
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
    question: '¿Qué buscas en Latin Love?',
    options: [
      { value: 'seria', label: 'Una relación seria' },
      { value: 'casual', label: 'Conocer y ver qué pasa' },
      { value: 'amistad', label: 'Nuevas amistades' },
    ],
  },
  {
    key: 'idealWeekend',
    question: '¿Cómo es tu fin de semana ideal?',
    options: [
      { value: 'aventura', label: 'Aventura y naturaleza' },
      { value: 'cena', label: 'Cena y conversación' },
      { value: 'casa', label: 'Casa, película y descanso' },
    ],
  },
  {
    key: 'partnerValue',
    question: '¿Qué valoras más en una pareja?',
    options: [
      { value: 'lealtad', label: 'Lealtad' },
      { value: 'humor', label: 'Sentido del humor' },
      { value: 'ambicion', label: 'Ambición' },
    ],
  },
  {
    key: 'wantsKids',
    question: '¿Quieres tener hijos?',
    options: [
      { value: 'si', label: 'Sí' },
      { value: 'no', label: 'No' },
      { value: 'quizas', label: 'Quizás' },
    ],
  },
]

type Phase = 'quiz' | 'loading' | 'result' | 'error'

function labelFor(index: number, value: string): string {
  const question = QUESTIONS[index]
  return question.options.find((option) => option.value === value)?.label ?? value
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

function affinityBadgeLabel(percent: number): string {
  if (percent >= 85) return 'Afinidad muy Alta'
  if (percent >= 65) return 'Afinidad Alta'
  if (percent >= 40) return 'Afinidad Media'
  return 'Afinidad Baja'
}

export function AfinidadCupidoPage() {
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
        pushToast({ title: '¡Es un match!', body: `Hiciste match con ${card.name}.` })
      } else {
        pushToast({ title: 'Like enviado', body: `Le diste like a ${card.name}.` })
      }
    } catch {
      pushToast({ title: 'No se pudo enviar el like', body: 'Intenta de nuevo más tarde.' })
    }
  }

  async function handleReject(card: CupidoRecommendationCard) {
    removeCard(card.id)
    try {
      await api.post<SwipeResult>('/swipes', { toUserId: card.id, action: 'PASS' })
    } catch {
      pushToast({ title: 'No se pudo rechazar', body: 'Intenta de nuevo más tarde.' })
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
            aria-label="Volver"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            ←
          </Link>
          <h1 className="text-3xl font-extrabold text-gray-900">Afinidad de Cupido</h1>
        </div>

        {(phase === 'quiz' || phase === 'loading') && (
          <div className="mt-8 rounded-2xl bg-white p-8 shadow-sm">
            <p className="text-sm font-semibold text-gray-400">
              Pregunta {currentIndex + 1} de {QUESTIONS.length}
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-brand-600 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <h2 className="mt-6 text-xl font-extrabold text-gray-900">{question.question}</h2>

            <div className="mt-6 flex flex-col gap-3">
              {question.options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={phase === 'loading'}
                  onClick={() => handleSelect(option.value)}
                  className="w-full rounded-xl border border-gray-200 px-5 py-3 text-left text-sm font-semibold text-gray-700 transition hover:border-brand-500 hover:bg-brand-50 disabled:opacity-50"
                >
                  {option.label}
                </button>
              ))}
            </div>

            {phase === 'loading' && <p className="mt-6 text-sm text-gray-500">Calculando tu afinidad...</p>}
          </div>
        )}

        {phase === 'error' && (
          <div className="mt-8 rounded-2xl bg-white p-8 text-center shadow-sm">
            <p className="text-gray-600">No se pudo calcular tu afinidad. Intenta de nuevo.</p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-4 rounded-full bg-brand-600 px-6 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Reintentar
            </button>
          </div>
        )}

        {phase === 'result' && recommendations && (
          <div className="mt-8">
            <div className="flex flex-col items-center rounded-2xl bg-white p-8 text-center shadow-sm">
              <div className="flex h-28 w-28 items-center justify-center rounded-full border-8 border-brand-500 text-3xl font-extrabold text-brand-600">
                {overallAffinity(recommendations.items)}%
              </div>
              <h2 className="mt-4 text-2xl font-extrabold text-gray-900">¡Encontramos personas afines a ti!</h2>
              <p className="mt-2 max-w-md text-sm text-gray-500">
                Con base en tus respuestas, esto es lo que Cupido cree que combina mejor contigo.
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {QUESTIONS.map((_, index) => {
                  const value = answers[QUESTIONS[index].key]
                  if (!value) return null
                  return (
                    <span
                      key={QUESTIONS[index].key}
                      className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600"
                    >
                      {labelFor(index, value)}
                    </span>
                  )
                })}
              </div>
            </div>

            {recommendations.items.length === 0 ? (
              <p className="mt-6 text-center text-gray-500">
                Todavía no tenemos recomendaciones para ti. Vuelve a intentarlo más tarde.
              </p>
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
                          <div className="flex h-full w-full items-center justify-center text-gray-400">Sin foto</div>
                        )}
                        <span className="absolute top-3 left-3 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">
                          {affinityBadgeLabel(card.affinityPercent)}
                        </span>
                        {card.isFeatured && (
                          <span className="absolute top-3 right-3 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-white">
                            ⭐ Destacado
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
                            aria-label="Rechazar"
                          >
                            ✕
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLike(card)}
                            className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-600 text-xl text-white hover:bg-brand-700"
                            aria-label="Me gusta"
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
