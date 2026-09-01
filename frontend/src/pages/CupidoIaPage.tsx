import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import type { CupidoAdvice, ExpandTipResult, Match } from '../types'

type CupidoMode = 'flechazo' | 'profile' | 'openers'

interface ModeOption {
  key: CupidoMode
  label: string
  needsMatch: boolean
}

const MODE_OPTIONS: ModeOption[] = [
  { key: 'flechazo', label: 'Analiza un flechazo', needsMatch: true },
  { key: 'profile', label: 'Mejora mi perfil', needsMatch: false },
  { key: 'openers', label: 'Iniciar conversación', needsMatch: true },
]

const UNAVAILABLE_MESSAGE = 'Cupido IA no está disponible en este momento. Intenta más tarde.'

export function CupidoIaPage() {
  const navigate = useNavigate()

  const [matches, setMatches] = useState<Match[]>([])
  const [isLoadingMatches, setIsLoadingMatches] = useState(true)
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null)

  const [activeMode, setActiveMode] = useState<CupidoMode | null>(null)
  const [advice, setAdvice] = useState<CupidoAdvice | null>(null)
  const [isLoadingAdvice, setIsLoadingAdvice] = useState(false)
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [loadError, setLoadError] = useState<'needs_match' | 'unavailable' | null>(null)

  const [expandedByIndex, setExpandedByIndex] = useState<Record<number, string>>({})
  const [tipErrorByIndex, setTipErrorByIndex] = useState<Record<number, string>>({})
  const [busyIndex, setBusyIndex] = useState<number | null>(null)

  useEffect(() => {
    api
      .get<Match[]>('/matches')
      .then((res) => {
        setMatches(res.data)
        if (res.data.length > 0) {
          setSelectedMatchId(res.data[0].id)
        }
      })
      .finally(() => setIsLoadingMatches(false))
  }, [])

  // Compartida por el clic inicial en un modo y por "Dame otra opción" — la
  // única diferencia es si se manda la lista de tips ya vistos, para que la
  // IA no repita casi lo mismo con otras palabras.
  async function fetchAdvice(mode: CupidoMode, previousTips: string[] = []) {
    const option = MODE_OPTIONS.find((item) => item.key === mode)
    if (option?.needsMatch && !selectedMatchId) {
      setLoadError('needs_match')
      return
    }

    const setBusy = previousTips.length > 0 ? setIsRegenerating : setIsLoadingAdvice
    setBusy(true)
    try {
      const params = previousTips.length > 0 ? { previousTip: previousTips } : undefined
      const url = mode === 'profile' ? '/cupido-ia/profile-tips' : `/cupido-ia/${mode}/${selectedMatchId}`
      const { data } = await api.get<CupidoAdvice>(url, { params })
      setAdvice(data)
      setLoadError(null)
      setExpandedByIndex({})
      setTipErrorByIndex({})
    } catch {
      setLoadError('unavailable')
    } finally {
      setBusy(false)
    }
  }

  function handleModeClick(mode: CupidoMode) {
    setActiveMode(mode)
    setAdvice(null)
    setLoadError(null)
    setExpandedByIndex({})
    setTipErrorByIndex({})
    void fetchAdvice(mode)
  }

  async function handleExpandTip(index: number, tipText: string) {
    setBusyIndex(index)
    setTipErrorByIndex((current) => {
      const next = { ...current }
      delete next[index]
      return next
    })
    try {
      const { data } = await api.post<ExpandTipResult>('/cupido-ia/expand-tip', { tip: tipText })
      setExpandedByIndex((current) => ({ ...current, [index]: data.text }))
    } catch {
      setTipErrorByIndex((current) => ({ ...current, [index]: 'No se pudo ampliar este consejo.' }))
    } finally {
      setBusyIndex(null)
    }
  }

  // Nunca manda nada por sí sola — lleva a la conversación real con el
  // mensaje ya escrito en el cuadro de texto, listo para que la persona lo
  // revise, lo edite y decida ella misma si lo envía.
  function handleUseMessage(tipText: string) {
    if (!selectedMatchId) return
    navigate(`/matches/${selectedMatchId}`, { state: { draftMessage: tipText } })
  }

  function handleAskTip(index: number, tipText: string) {
    if (activeMode === 'profile') {
      handleExpandTip(index, tipText)
    } else {
      handleUseMessage(tipText)
    }
  }

  const hasMatches = matches.length > 0

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl p-6">
        <div className="flex items-center gap-4">
          <Link
            to="/advanced-features"
            aria-label="Volver"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            ←
          </Link>
          <h1 className="text-3xl font-extrabold text-gray-900">Cupido IA</h1>
        </div>

        {!isLoadingMatches && matches.length > 1 && (
          <div className="mt-6 max-w-sm">
            <label htmlFor="cupido-match" className="block text-xs font-bold tracking-wide text-gray-400 uppercase">
              Match a analizar
            </label>
            <select
              id="cupido-match"
              value={selectedMatchId ?? ''}
              onChange={(event) => setSelectedMatchId(event.target.value)}
              className="mt-2 w-full rounded-xl border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              {matches.map((match) => (
                <option key={match.id} value={match.id}>
                  {match.otherUser.name}
                  {match.status === 'PENDING' ? ' (Pendiente)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-[280px_1fr]">
          <div className="flex flex-col items-center gap-4 rounded-2xl bg-white p-6 text-center shadow-sm">
            <span
              className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-2xl"
              aria-hidden
            >
              💘
            </span>
            <p className="text-sm font-bold tracking-wide text-gray-500 uppercase">¿En qué te ayudo?</p>

            <div className="flex w-full flex-col gap-3">
              {MODE_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => handleModeClick(option.key)}
                  className={`w-full rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${
                    activeMode === option.key
                      ? 'border-brand-500 bg-brand-50 text-brand-700'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {option.label}
                  {option.needsMatch && !isLoadingMatches && !hasMatches && (
                    <span className="mt-1 block text-xs font-normal text-gray-400">Necesitas un match</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <p className="text-xs font-bold tracking-wide text-brand-600 uppercase">Consejo de Cupido IA</p>

            {!activeMode && (
              <p className="mt-4 text-gray-500">Elige un modo a la izquierda para recibir consejos personalizados.</p>
            )}

            {activeMode && loadError === 'needs_match' && (
              <p className="mt-4 text-gray-500">
                Este modo necesita que ya tengas un match. Sigue explorando personas en Descubrir para conseguir uno.
              </p>
            )}

            {activeMode && loadError === 'unavailable' && <p className="mt-4 text-gray-500">{UNAVAILABLE_MESSAGE}</p>}

            {activeMode && isLoadingAdvice && <p className="mt-4 text-gray-500">Cupido está pensando...</p>}

            {activeMode && !isLoadingAdvice && !loadError && advice && (
              <div className="mt-4">
                <h2 className="text-2xl font-extrabold text-gray-900">{advice.headline}</h2>
                <p className="mt-2 text-gray-600">{advice.description}</p>

                <ol className="mt-6 flex flex-col gap-4">
                  {advice.tips.map((tip, index) => (
                    <li key={index} className="rounded-xl border border-gray-200 p-4">
                      <div className="flex items-start gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                          {index + 1}
                        </span>
                        <p className="flex-1 text-sm text-gray-700">{tip}</p>
                        <button
                          type="button"
                          disabled={busyIndex === index}
                          onClick={() => handleAskTip(index, tip)}
                          className="shrink-0 rounded-full bg-brand-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                        >
                          {activeMode === 'profile'
                            ? busyIndex === index
                              ? 'Ampliando...'
                              : 'Ampliar consejo'
                            : 'Usar este mensaje'}
                        </button>
                      </div>
                      {tipErrorByIndex[index] && (
                        <p className="mt-2 pl-9 text-xs text-red-500">{tipErrorByIndex[index]}</p>
                      )}
                      {expandedByIndex[index] && (
                        <p className="mt-2 rounded-lg bg-brand-50 p-3 pl-9 text-sm text-gray-700">
                          {expandedByIndex[index]}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>

                <button
                  type="button"
                  onClick={() => void fetchAdvice(activeMode, advice.tips)}
                  disabled={isRegenerating}
                  className="mt-4 text-sm font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50"
                >
                  {isRegenerating ? 'Pensando en algo distinto...' : '↻ Dame otra opción'}
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </AppShell>
  )
}
