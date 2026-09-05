import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { isAxiosError } from 'axios'
import { api } from '../lib/api'
import { TabBar } from '../components/admin/TabBar'
import { IdentityTab } from '../components/admin/npcEditor/IdentityTab'
import { SuggestWithAiModal } from '../components/admin/npcEditor/SuggestWithAiModal'
import { PersonalityTab } from '../components/admin/npcEditor/PersonalityTab'
import { ConversationStyleTab } from '../components/admin/npcEditor/ConversationStyleTab'
import { LikesLimitsTab } from '../components/admin/npcEditor/LikesLimitsTab'
import { KnowledgeTab } from '../components/admin/npcEditor/KnowledgeTab'
import { LifeGoalsTab } from '../components/admin/npcEditor/LifeGoalsTab'
import { FearsTab } from '../components/admin/npcEditor/FearsTab'
import { AppearanceRelationsTab } from '../components/admin/npcEditor/AppearanceRelationsTab'
import { BehaviorTab } from '../components/admin/npcEditor/BehaviorTab'
import { composeNpcSystemPrompt } from '../lib/composeNpcSystemPrompt'
import { NpcPhotoManager } from '../components/admin/NpcPhotoManager'
import type { NpcDetail, NpcDraft, NpcSuggestResponse } from '../types'

const TAB_KEYS = [
  'identity',
  'personality',
  'style',
  'likesLimits',
  'knowledge',
  'lifeGoals',
  'fears',
  'appearance',
  'behavior',
] as const
type TabKey = (typeof TAB_KEYS)[number]

const TABS: { key: TabKey; label: string }[] = [
  { key: 'identity', label: 'Identidad' },
  { key: 'personality', label: 'Personalidad e historia' },
  { key: 'style', label: 'Estilo de conversación' },
  { key: 'likesLimits', label: 'Gustos y límites' },
  { key: 'knowledge', label: 'Conocimiento' },
  { key: 'lifeGoals', label: 'Vida y metas' },
  { key: 'fears', label: 'Miedos e inseguridades' },
  { key: 'appearance', label: 'Apariencia y relaciones' },
  { key: 'behavior', label: 'Evolución y comportamiento' },
]

// Mapea cada campo de nivel superior del schema a la pestaña donde vive, para
// poder saltar automáticamente a la pestaña con el error cuando falla la
// validación — sin esto, un error en una pestaña que el dev nunca abrió sería
// indetectable.
const FIELD_TO_TAB: Record<string, TabKey> = {
  name: 'identity',
  birthdate: 'identity',
  gender: 'identity',
  bio: 'identity',
  country: 'identity',
  city: 'identity',
  interestIds: 'identity',
  customTags: 'identity',
  intentions: 'identity',
  primaryLanguage: 'identity',
  otherLanguages: 'identity',
  archetype: 'personality',
  personality: 'personality',
  backstory: 'personality',
  motivation: 'personality',
  secrets: 'personality',
  conversationStyle: 'style',
  likes: 'likesLimits',
  dislikes: 'likesLimits',
  boundaryTopics: 'likesLimits',
  discomfortTriggers: 'likesLimits',
  knowledgeTopics: 'knowledge',
  lifeGoals: 'lifeGoals',
  appGoals: 'lifeGoals',
  lifestyle: 'lifeGoals',
  fears: 'fears',
  insecurities: 'fears',
  appearance: 'appearance',
  socialCircle: 'appearance',
  definingEvents: 'appearance',
  mutableTraits: 'behavior',
  immutableTraits: 'behavior',
  systemPrompt: 'behavior',
  replyDelayMinMs: 'behavior',
  replyDelayMaxMs: 'behavior',
  active: 'behavior',
}

const EMPTY_DRAFT: NpcDraft = {
  name: '',
  birthdate: '',
  gender: 'FEMALE',
  bio: '',
  country: '',
  city: '',
  interestIds: [],
  customTags: [],
  intentions: [],
  // Toda la comunidad de la app es hispanohablante — el idioma por defecto de
  // un personaje nuevo siempre es español, no "Sin especificar".
  primaryLanguage: 'es',
  otherLanguages: [],
  archetype: '',
  personality: '',
  backstory: '',
  motivation: '',
  secrets: '',
  conversationStyle: {
    replyLength: 'medium',
    questionFrequency: 3,
    emojiUsage: 3,
    formality: 3,
    sarcasm: 3,
    spontaneity: 3,
    energy: 3,
    regionalSlang: 3,
    abbreviations: 3,
    jokeFrequency: 3,
    topicInitiative: 3,
  },
  likes: [],
  dislikes: [],
  knowledgeTopics: [],
  lifeGoals: [],
  fears: [],
  insecurities: [],
  appGoals: [],
  boundaryTopics: [],
  discomfortTriggers: [],
  lifestyle: {
    workSchedule: '',
    sleepSchedule: '',
    daysOff: [],
    chronotype: 'flexible',
    routines: '',
  },
  mutableTraits: [],
  immutableTraits: [],
  appearance: {
    hair: '',
    height: '',
    style: '',
    tattoos: '',
    piercings: '',
    distinctiveFeatures: '',
    accessories: '',
  },
  socialCircle: [],
  definingEvents: [],
  systemPrompt: '',
  replyDelayMinMs: 2000,
  replyDelayMaxMs: 6000,
  active: true,
  // Quien usa este editor completo casi siempre está construyendo un
  // personaje real — el pool de bots decorativos se crea aparte, en
  // DecorativeBotsPage.tsx, que sí manda DECORATIVE_REJECT explícito.
  matchBehavior: 'FEATURED_MATCH',
  contactPhone: '',
  phoneTrustThreshold: 50,
  saraCharacterCode: '',
}

function detailToDraft(detail: NpcDetail): NpcDraft {
  const { id: _id, email: _email, createdAt: _createdAt, updatedAt: _updatedAt, ...draft } = detail
  return { ...draft, birthdate: draft.birthdate.slice(0, 10) }
}

export function NpcEditorPage() {
  const { id } = useParams<{ id?: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()

  const [npcName, setNpcName] = useState<string | null>(null)
  const [npcEmail, setNpcEmail] = useState<string | null>(null)
  const [draft, setDraft] = useState<NpcDraft>(EMPTY_DRAFT)
  const [activeTab, setActiveTab] = useState<TabKey>('identity')
  const [errorTabs, setErrorTabs] = useState<Set<TabKey>>(new Set())
  const [isLoading, setIsLoading] = useState(isEdit)
  const [loadError, setLoadError] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isSuggesting, setIsSuggesting] = useState(false)
  const [showSuggestModal, setShowSuggestModal] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [suggestSuccess, setSuggestSuccess] = useState<string | null>(null)
  const [inconsistencies, setInconsistencies] = useState<string[]>([])

  function loadNpc() {
    if (!id) return
    setIsLoading(true)
    setLoadError(false)
    api
      .get<NpcDetail>(`/admin/npcs/${id}`)
      .then((res) => {
        setDraft(detailToDraft(res.data))
        setNpcName(res.data.name)
        setNpcEmail(res.data.email)
      })
      .catch(() => {
        // Sin esto, un fallo acá dejaba el formulario con EMPTY_DRAFT sin
        // ningún aviso — guardar desde ahí sobreescribiría al personaje real
        // con valores vacíos. Bloquea el formulario en vez de mostrarlo.
        setLoadError(true)
      })
      .finally(() => setIsLoading(false))
  }

  useEffect(loadNpc, [id])

  function update<K extends keyof NpcDraft>(key: K, value: NpcDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setErrorTabs(new Set())
    setIsSaving(true)
    try {
      if (isEdit) {
        await api.put(`/admin/npcs/${id}`, draft)
      } else {
        await api.post('/admin/npcs', draft)
      }
      navigate('/admin')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      const issues = isAxiosError(err) ? err.response?.data?.issues : undefined
      const firstIssue = Array.isArray(issues) ? issues[0] : undefined
      setError(firstIssue?.message ?? message ?? 'No se pudo guardar el personaje.')

      if (Array.isArray(issues)) {
        const tabs = new Set<TabKey>()
        for (const issue of issues) {
          const topField = issue.path?.[0]
          const tab = FIELD_TO_TAB[topField]
          if (tab) tabs.add(tab)
        }
        setErrorTabs(tabs)
        if (firstIssue?.path?.[0] && FIELD_TO_TAB[firstIssue.path[0]]) {
          setActiveTab(FIELD_TO_TAB[firstIssue.path[0]])
        }
      }
    } finally {
      setIsSaving(false)
    }
  }

  async function handleSuggest(freeformNotes: string) {
    setIsSuggesting(true)
    setError(null)
    setSuggestSuccess(null)
    try {
      const { data } = await api.post<NpcSuggestResponse>('/admin/npcs/suggest', {
        ...(freeformNotes ? { freeformNotes } : {}),
        name: draft.name,
        gender: draft.gender,
        archetype: draft.archetype,
        personality: draft.personality,
        backstory: draft.backstory,
        motivation: draft.motivation,
        secrets: draft.secrets,
        bio: draft.bio,
        country: draft.country,
        city: draft.city,
        conversationStyle: draft.conversationStyle,
        likes: draft.likes,
        dislikes: draft.dislikes,
        lifestyle: draft.lifestyle,
        appearance: draft.appearance,
        mutableTraits: draft.mutableTraits,
        immutableTraits: draft.immutableTraits,
        lifeGoals: draft.lifeGoals,
        fears: draft.fears,
        insecurities: draft.insecurities,
        appGoals: draft.appGoals,
        boundaryTopics: draft.boundaryTopics,
        discomfortTriggers: draft.discomfortTriggers,
        knowledgeTopics: draft.knowledgeTopics,
        definingEvents: draft.definingEvents,
        socialCircle: draft.socialCircle,
      })

      // Con el borrador vacío, la IA genera el personaje completo (identidad
      // incluida); con uno parcial, solo llena lo que falta (ver
      // keepOnlyEmptyFields en el backend). El systemPrompt nunca lo genera la
      // IA directamente — se compone acá a partir de todo lo demás, igual que
      // el botón "Generar" de la pestaña Comportamiento, pero solo si el dev no
      // había escrito ya el suyo.
      const merged: NpcDraft = { ...draft, ...data.suggestions }
      const withPrompt = draft.systemPrompt.trim()
        ? merged
        : { ...merged, systemPrompt: composeNpcSystemPrompt(merged) }
      setDraft(withPrompt)
      setInconsistencies(data.inconsistencies)

      // Salta a la primera pestaña que la IA rellenó — si el dev se queda en la
      // pestaña por defecto sin que nada cambiara ahí, parece que el botón no
      // hizo nada.
      const touchedTabs = Array.from(
        new Set(
          Object.keys(data.suggestions)
            .map((field) => FIELD_TO_TAB[field])
            .filter((tab): tab is TabKey => Boolean(tab))
        )
      )
      if (touchedTabs.length > 0) {
        setActiveTab(touchedTabs[0])
        const labels = touchedTabs.map((key) => TABS.find((t) => t.key === key)?.label ?? key)
        setSuggestSuccess(`Sugerencias aplicadas en: ${labels.join(', ')}.`)
      }
    } catch (err) {
      // Mismo tratamiento que handleSubmit más abajo — sin esto, cualquier
      // fallo de validación (ej. un campo que ya se había llenado a mano con
      // un valor fuera de rango) solo mostraba "Validation failed" genérico,
      // sin decir cuál campo ni en qué pestaña, dejando el botón inservible
      // sin pista de cómo arreglarlo.
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      const issues = isAxiosError(err) ? err.response?.data?.issues : undefined
      const firstIssue = Array.isArray(issues) ? issues[0] : undefined
      setError(firstIssue?.message ?? message ?? 'No se pudo generar sugerencias.')

      if (Array.isArray(issues) && firstIssue?.path?.[0] && FIELD_TO_TAB[firstIssue.path[0]]) {
        setActiveTab(FIELD_TO_TAB[firstIssue.path[0]])
      }
    } finally {
      setIsSuggesting(false)
      setShowSuggestModal(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-gray-500">Cargando personaje...</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-gray-50 text-center">
        <p className="text-sm text-red-600">No se pudo cargar este personaje. No se muestra el formulario para evitar guardar encima con valores vacíos.</p>
        <button
          type="button"
          onClick={loadNpc}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Reintentar
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white px-4 py-4">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between">
          <div>
            <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
              ← Volver al dashboard
            </Link>
            <h1 className="text-xl font-extrabold text-gray-900">
              {isEdit ? npcName ?? 'Editar personaje' : 'Crear nuevo personaje'}
            </h1>
            {isEdit && npcEmail && <p className="text-xs text-gray-400">{npcEmail}</p>}
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-gray-500">
              Comportamiento
              <select
                value={draft.matchBehavior}
                onChange={(event) => update('matchBehavior', event.target.value as NpcDraft['matchBehavior'])}
                className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm font-medium text-gray-800"
              >
                <option value="FEATURED_MATCH">✨ Destacado (hace match y chatea)</option>
                <option value="DECORATIVE_REJECT">🎭 Decorativo (siempre rechaza)</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => setShowSuggestModal(true)}
              disabled={isSuggesting}
              className="rounded-lg border border-brand-300 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-60"
            >
              {isSuggesting ? 'Pensando...' : '✨ Sugerir con IA'}
            </button>
          </div>
        </div>
      </header>

      {/* Antes esta pantalla no tenía ningún control de fotos — para el
          personaje destacado (con el que de verdad conversan los usuarios
          reales) no había forma de ponerle o cambiarle la foto desde acá.
          Solo tiene sentido una vez el personaje ya existe: uno nuevo aún no
          tiene id al que subirle nada. */}
      {isEdit && id && (
        <div className="mx-auto mt-4 w-full max-w-4xl px-4">
          <div className="rounded-xl bg-white p-4 shadow-sm">
            <p className="text-xs font-bold tracking-widest text-gray-400 uppercase">Fotos</p>
            <div className="mt-2">
              <NpcPhotoManager npcId={id} />
            </div>
          </div>
        </div>
      )}

      {suggestSuccess && (
        <div className="mx-auto mt-4 w-full max-w-4xl px-4">
          <div className="flex items-start justify-between gap-3 rounded-lg bg-green-100 px-4 py-3 text-sm text-green-700">
            <p>✨ {suggestSuccess}</p>
            <button
              type="button"
              onClick={() => setSuggestSuccess(null)}
              className="shrink-0 text-green-700 hover:text-green-900"
              aria-label="Descartar"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {inconsistencies.length > 0 && (
        <div className="mx-auto mt-4 w-full max-w-4xl px-4">
          <div className="flex items-start justify-between gap-3 rounded-lg bg-yellow-100 px-4 py-3 text-sm text-yellow-700">
            <div>
              <p className="font-semibold">Posibles inconsistencias detectadas:</p>
              <ul className="mt-1 list-inside list-disc">
                {inconsistencies.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setInconsistencies([])}
              className="shrink-0 text-yellow-700 hover:text-yellow-900"
              aria-label="Descartar"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mx-auto w-full max-w-4xl px-4 py-6">
        <TabBar tabs={TABS} activeTab={activeTab} onChange={setActiveTab} errorTabs={errorTabs} />

        <div className="rounded-b-xl rounded-tr-xl bg-white p-5 shadow-sm">
          {activeTab === 'identity' && <IdentityTab draft={draft} update={update} />}
          {activeTab === 'personality' && <PersonalityTab draft={draft} update={update} />}
          {activeTab === 'style' && <ConversationStyleTab draft={draft} update={update} />}
          {activeTab === 'likesLimits' && <LikesLimitsTab draft={draft} update={update} />}
          {activeTab === 'knowledge' && <KnowledgeTab draft={draft} update={update} />}
          {activeTab === 'lifeGoals' && <LifeGoalsTab draft={draft} update={update} />}
          {activeTab === 'fears' && <FearsTab draft={draft} update={update} />}
          {activeTab === 'appearance' && <AppearanceRelationsTab draft={draft} update={update} />}
          {activeTab === 'behavior' && <BehaviorTab draft={draft} update={update} />}
        </div>

        {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

        <div className="mt-6 flex justify-end gap-3">
          <Link
            to="/admin"
            className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-500 hover:bg-gray-100"
          >
            Cancelar
          </Link>
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {isSaving ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear personaje'}
          </button>
        </div>
      </form>

      <AnimatePresence>
        {showSuggestModal && (
          <SuggestWithAiModal
            isSubmitting={isSuggesting}
            onCancel={() => setShowSuggestModal(false)}
            onSubmit={handleSuggest}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
