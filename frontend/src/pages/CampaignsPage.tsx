import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AdminShell } from '../components/admin/AdminShell'
import { api } from '../lib/api'
import type {
  AudienceFilter,
  Campaign,
  CampaignChannel,
  CampaignEmailGenerateResult,
  CampaignPreview,
  EmailTemplate,
  Gender,
  NpcSummary,
  RecipientStatus,
  TemplateCategory,
} from '../types'

const CATEGORY_LABELS: Record<TemplateCategory, string> = {
  ANNOUNCEMENT: 'Anuncio',
  PROMOTION: 'Promoción',
  REMINDER: 'Recordatorio',
  PLATFORM_UPDATE: 'Cambio en la plataforma',
  OTHER: 'Otro',
}

const GENDER_LABELS: Record<Gender, string> = {
  MALE: 'Hombres',
  FEMALE: 'Mujeres',
  TRANS: 'Trans',
  OTHER: 'Otro',
}

function describeAudience(audience: AudienceFilter | null, npcNameById: Map<string, string>): string {
  if (!audience) return 'Todos los usuarios'
  const parts: string[] = []
  if (audience.genders?.length) parts.push(audience.genders.map((g) => GENDER_LABELS[g]).join('/'))
  if (audience.minMatches !== undefined) parts.push(`${audience.minMatches}+ matches`)
  if (audience.maxMatches !== undefined) parts.push(`hasta ${audience.maxMatches} matches`)
  if (audience.npcUserId) parts.push(`habló con ${npcNameById.get(audience.npcUserId) ?? 'un personaje'}`)
  return parts.length ? parts.join(' · ') : 'Todos los usuarios'
}

const STATUS_BADGE: Record<Campaign['status'], string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  SENDING: 'bg-yellow-100 text-yellow-700',
  COMPLETED: 'bg-green-100 text-green-700',
  CANCELED: 'bg-red-100 text-red-700',
}

const STATUS_LABEL: Record<Campaign['status'], string> = {
  DRAFT: 'Borrador',
  SENDING: 'Enviando',
  COMPLETED: 'Completada',
  CANCELED: 'Cancelada',
}

const RECIPIENT_LABEL: Record<RecipientStatus, string> = {
  PENDING: 'pendientes',
  SENDING: 'enviando',
  SENT: 'enviados',
  FAILED: 'fallidos',
  SKIPPED: 'omitidos',
}

function parseVariables(text: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const [key, ...rest] = line.split(':')
    if (!key?.trim() || rest.length === 0) continue
    result[key.trim()] = rest.join(':').trim()
  }
  return result
}

export function CampaignsPage() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [channel, setChannel] = useState<CampaignChannel>('EMAIL')
  const [name, setName] = useState('')
  const [sendRatePerMinute, setSendRatePerMinute] = useState(60)
  const [templateId, setTemplateId] = useState('')
  const [subject, setSubject] = useState('')
  const [heading, setHeading] = useState('')
  const [bodyText, setBodyText] = useState('')
  const [ctaLabel, setCtaLabel] = useState('')
  const [ctaUrl, setCtaUrl] = useState('')
  const [whatsappTemplateSid, setWhatsappTemplateSid] = useState('')
  const [whatsappVariablesText, setWhatsappVariablesText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [npcs, setNpcs] = useState<NpcSummary[]>([])
  const [audienceMode, setAudienceMode] = useState<'all' | 'segment'>('all')
  const [audienceGenders, setAudienceGenders] = useState<Gender[]>([])
  const [minMatches, setMinMatches] = useState('')
  const [maxMatches, setMaxMatches] = useState('')
  const [npcUserId, setNpcUserId] = useState('')
  const [audienceCount, setAudienceCount] = useState<number | 'loading' | null>(null)

  const npcNameById = new Map(npcs.map((n) => [n.id, n.name ?? n.email]))
  const featuredNpcs = npcs.filter((n) => n.matchBehavior === 'FEATURED_MATCH')

  function currentAudience(): AudienceFilter | undefined {
    if (audienceMode === 'all') return undefined
    const audience: AudienceFilter = {}
    if (audienceGenders.length) audience.genders = audienceGenders
    if (minMatches.trim()) audience.minMatches = Number(minMatches)
    if (maxMatches.trim()) audience.maxMatches = Number(maxMatches)
    if (npcUserId) audience.npcUserId = npcUserId
    return audience
  }

  function toggleGender(gender: Gender) {
    setAudienceGenders((current) => (current.includes(gender) ? current.filter((g) => g !== gender) : [...current, gender]))
  }

  const [aiDescription, setAiDescription] = useState('')
  const [aiCategory, setAiCategory] = useState<TemplateCategory>('ANNOUNCEMENT')
  const [isGenerating, setIsGenerating] = useState(false)
  const [genError, setGenError] = useState<string | null>(null)

  const [previews, setPreviews] = useState<Record<string, CampaignPreview | 'loading'>>({})

  function load() {
    setIsLoading(true)
    Promise.all([
      api.get<EmailTemplate[]>('/admin/campaigns/templates'),
      api.get<Campaign[]>('/admin/campaigns'),
      api.get<NpcSummary[]>('/admin/npcs'),
    ])
      .then(([templatesRes, campaignsRes, npcsRes]) => {
        setTemplates(templatesRes.data)
        setCampaigns(campaignsRes.data)
        setNpcs(npcsRes.data)
      })
      .catch(() => setError('No se pudieron cargar las campañas.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  // Recalcula "a cuánta gente le llega" mientras el admin todavía está
  // ajustando los filtros, antes de guardar nada — igual criterio de
  // debounce que el resto del panel para no disparar una consulta por tecla.
  useEffect(() => {
    if (!showForm) return
    const audience = currentAudience()
    setAudienceCount('loading')
    const timer = setTimeout(() => {
      api
        .post<{ count: number }>('/admin/campaigns/audience/count', { channel, audience })
        .then(({ data }) => setAudienceCount(data.count))
        .catch(() => setAudienceCount(null))
    }, 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm, channel, audienceMode, audienceGenders, minMatches, maxMatches, npcUserId])

  function applyTemplate(id: string) {
    setTemplateId(id)
    const template = templates.find((t) => t.id === id)
    if (!template) return
    setSubject(template.subject)
    setHeading(template.heading)
    setBodyText(template.bodyParagraphs.join('\n\n'))
    setCtaLabel(template.ctaLabel ?? '')
    setCtaUrl(template.ctaUrl ?? '')
  }

  async function generateWithAi() {
    setGenError(null)
    setIsGenerating(true)
    try {
      const { data } = await api.post<CampaignEmailGenerateResult>('/admin/campaigns/templates/generate', {
        description: aiDescription,
        category: aiCategory,
      })
      setTemplateId('')
      setSubject(data.subject)
      setHeading(data.heading)
      setBodyText(data.bodyParagraphs.join('\n\n'))
      setCtaLabel(data.ctaLabel ?? '')
      setCtaUrl(data.ctaUrl ?? '')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setGenError(message ?? 'No se pudo generar el correo con IA.')
    } finally {
      setIsGenerating(false)
    }
  }

  async function createCampaign(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const audience = currentAudience()
      const body =
        channel === 'EMAIL'
          ? {
              name,
              channel,
              sendRatePerMinute,
              audience,
              subject,
              heading,
              bodyParagraphs: bodyText.split('\n\n').map((p) => p.trim()).filter(Boolean),
              ctaLabel: ctaLabel || undefined,
              ctaUrl: ctaUrl || undefined,
            }
          : {
              name,
              channel,
              sendRatePerMinute,
              audience,
              whatsappTemplateSid,
              whatsappVariables: parseVariables(whatsappVariablesText),
            }
      await api.post('/admin/campaigns', body)
      setShowForm(false)
      setName('')
      setTemplateId('')
      setSubject('')
      setHeading('')
      setBodyText('')
      setCtaLabel('')
      setCtaUrl('')
      setWhatsappTemplateSid('')
      setWhatsappVariablesText('')
      setAudienceMode('all')
      setAudienceGenders([])
      setMinMatches('')
      setMaxMatches('')
      setNpcUserId('')
      load()
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo crear la campaña.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function togglePreview(campaignId: string) {
    if (campaignId in previews) {
      setPreviews((current) => {
        const next = { ...current }
        delete next[campaignId]
        return next
      })
      return
    }
    setPreviews((current) => ({ ...current, [campaignId]: 'loading' }))
    try {
      const { data } = await api.post<CampaignPreview>(`/admin/campaigns/${campaignId}/preview`)
      setPreviews((current) => ({ ...current, [campaignId]: data }))
    } catch {
      setPreviews((current) => {
        const next = { ...current }
        delete next[campaignId]
        return next
      })
    }
  }

  async function sendTest(campaignId: string) {
    setError(null)
    setNotice(null)
    try {
      await api.post(`/admin/campaigns/${campaignId}/send-test`)
      setNotice('Prueba enviada.')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo enviar la prueba.')
    }
  }

  async function startCampaign(campaignId: string) {
    if (!window.confirm('¿Iniciar el envío? Va a empezar a mandarse de forma escalonada.')) return
    setError(null)
    setNotice(null)
    try {
      await api.post(`/admin/campaigns/${campaignId}/start`)
      load()
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo iniciar la campaña.')
    }
  }

  async function cancelCampaign(campaignId: string) {
    setError(null)
    try {
      await api.post(`/admin/campaigns/${campaignId}/cancel`)
      load()
    } catch {
      setError('No se pudo cancelar la campaña.')
    }
  }

  return (
    <AdminShell>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <div className="mt-1 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-brand-600">Campañas</h1>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {showForm ? 'Cancelar' : '+ Nueva campaña'}
          </button>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Correo y WhatsApp para anuncios, cambios de plataforma, promociones y recordatorios. El
          envío es escalonado, no todo de una sola vez.
        </p>

        {/* A nivel de página (no solo dentro del formulario) — antes un error
            de "Enviar prueba"/"Iniciar"/"Cancelar" (acciones de la lista, no
            del formulario) se guardaba en este mismo estado pero no había
            dónde mostrarlo si el formulario estaba cerrado, así que quedaba
            invisible. */}
        {error && !showForm && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p className="mt-3 rounded-lg bg-green-50 px-4 py-2 text-sm text-green-800">{notice}</p>}

        {showForm && (
          <form onSubmit={createCampaign} className="mt-4 rounded-xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap gap-3">
              <input
                required
                placeholder="Nombre de la campaña"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-w-[200px] flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as CampaignChannel)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="EMAIL">Correo</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
              <input
                type="number"
                min={1}
                max={600}
                value={sendRatePerMinute}
                onChange={(e) => setSendRatePerMinute(Number(e.target.value))}
                title="Envíos por minuto"
                className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="mt-4 rounded-lg border border-gray-200 p-3">
              <p className="text-xs font-semibold text-gray-500">Audiencia</p>
              <div className="mt-2 flex gap-4">
                <label className="flex items-center gap-1.5 text-sm text-gray-700">
                  <input
                    type="radio"
                    checked={audienceMode === 'all'}
                    onChange={() => setAudienceMode('all')}
                  />
                  Todos los usuarios
                </label>
                <label className="flex items-center gap-1.5 text-sm text-gray-700">
                  <input
                    type="radio"
                    checked={audienceMode === 'segment'}
                    onChange={() => setAudienceMode('segment')}
                  />
                  Segmentar
                </label>
              </div>

              {audienceMode === 'segment' && (
                <div className="mt-3 flex flex-col gap-3">
                  <div>
                    <p className="text-xs text-gray-500">Género</p>
                    <div className="mt-1 flex flex-wrap gap-3">
                      {(Object.keys(GENDER_LABELS) as Gender[]).map((gender) => (
                        <label key={gender} className="flex items-center gap-1.5 text-sm text-gray-700">
                          <input
                            type="checkbox"
                            checked={audienceGenders.includes(gender)}
                            onChange={() => toggleGender(gender)}
                          />
                          {GENDER_LABELS[gender]}
                        </label>
                      ))}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-400">Ninguno marcado = cualquier género.</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-gray-500">Matches</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="mínimo"
                      value={minMatches}
                      onChange={(e) => setMinMatches(e.target.value)}
                      className="w-24 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                    />
                    <span className="text-xs text-gray-400">a</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="máximo"
                      value={maxMatches}
                      onChange={(e) => setMaxMatches(e.target.value)}
                      className="w-24 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <select
                      value={npcUserId}
                      onChange={(e) => setNpcUserId(e.target.value)}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    >
                      <option value="">Sin filtrar por personaje</option>
                      {featuredNpcs.map((npc) => (
                        <option key={npc.id} value={npc.id}>
                          Habló con {npc.name ?? npc.email}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <p className="mt-3 text-sm font-semibold text-brand-600">
                {audienceCount === 'loading' && 'Calculando destinatarios...'}
                {audienceCount !== 'loading' && audienceCount !== null && `≈ ${audienceCount} personas recibirán este envío`}
                {audienceCount === null && 'No se pudo calcular la audiencia.'}
              </p>
            </div>

            {channel === 'EMAIL' ? (
              <div className="mt-4 flex flex-col gap-3">
                <select
                  value={templateId}
                  onChange={(e) => applyTemplate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                >
                  <option value="">Escribir manualmente / generar con IA</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {CATEGORY_LABELS[t.category]}
                    </option>
                  ))}
                </select>

                <div className="rounded-lg border border-dashed border-gray-300 p-3">
                  <p className="text-xs font-semibold text-gray-500">Generar con IA</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <select
                      value={aiCategory}
                      onChange={(e) => setAiCategory(e.target.value as TemplateCategory)}
                      className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <input
                      placeholder="Describe qué quieres comunicar..."
                      value={aiDescription}
                      onChange={(e) => setAiDescription(e.target.value)}
                      className="min-w-[200px] flex-1 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={generateWithAi}
                      disabled={isGenerating || !aiDescription.trim()}
                      className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-gray-900 disabled:opacity-60"
                    >
                      {isGenerating ? 'Generando...' : 'Generar'}
                    </button>
                  </div>
                  {genError && <p className="mt-1 text-xs text-red-500">{genError}</p>}
                </div>

                <input
                  required
                  placeholder="Asunto"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Encabezado dentro del correo"
                  value={heading}
                  onChange={(e) => setHeading(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                <textarea
                  required
                  placeholder="Cuerpo del correo (separa párrafos con una línea en blanco)"
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  rows={5}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <input
                    placeholder="Texto del botón (opcional)"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="URL del botón (opcional)"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-3">
                <p className="text-xs text-gray-500">
                  WhatsApp exige plantillas pre-aprobadas por Meta — no se puede mandar texto libre.
                </p>
                <input
                  required
                  placeholder="SID de la plantilla de Twilio"
                  value={whatsappTemplateSid}
                  onChange={(e) => setWhatsappTemplateSid(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                <textarea
                  placeholder={'Variables, una por línea: nombre: valor'}
                  value={whatsappVariablesText}
                  onChange={(e) => setWhatsappVariablesText(e.target.value)}
                  rows={3}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isSubmitting ? 'Guardando...' : 'Guardar como borrador'}
            </button>
          </form>
        )}

        {isLoading && <p className="mt-4 text-gray-500">Cargando...</p>}
        {!isLoading && campaigns.length === 0 && <p className="mt-4 text-gray-500">Todavía no hay campañas.</p>}

        <ul className="mt-4 flex flex-col gap-3">
          {campaigns.map((c) => (
            <li key={c.id} className="rounded-xl bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-gray-900">
                    {c.channel === 'EMAIL' ? '✉️' : '💬'} {c.name}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400">
                    {STATUS_LABEL[c.status]} · {c.sendRatePerMinute}/min · creada {new Date(c.createdAt).toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400">🎯 {describeAudience(c.audience, npcNameById)}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[c.status]}`}>
                  {STATUS_LABEL[c.status]}
                </span>
              </div>

              {Object.keys(c.recipientCounts).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {(Object.entries(c.recipientCounts) as [RecipientStatus, number][]).map(([status, count]) => (
                    <span key={status} className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      {count} {RECIPIENT_LABEL[status]}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-3 border-t border-gray-100 pt-3">
                <button
                  type="button"
                  onClick={() => togglePreview(c.id)}
                  className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                >
                  {c.id in previews ? 'Ocultar preview' : 'Vista previa'}
                </button>
                {c.status === 'DRAFT' && (
                  <>
                    <button
                      type="button"
                      onClick={() => sendTest(c.id)}
                      className="text-xs font-semibold text-gray-500 hover:text-gray-700"
                    >
                      Enviar prueba a mí
                    </button>
                    <button
                      type="button"
                      onClick={() => startCampaign(c.id)}
                      className="text-xs font-semibold text-green-600 hover:text-green-700"
                    >
                      Iniciar envío
                    </button>
                  </>
                )}
                {c.status === 'SENDING' && (
                  <button
                    type="button"
                    onClick={() => cancelCampaign(c.id)}
                    className="text-xs font-semibold text-red-600 hover:text-red-700"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              {previews[c.id] === 'loading' && <p className="mt-2 text-xs text-gray-400">Cargando preview...</p>}
              {previews[c.id] && previews[c.id] !== 'loading' && (
                <div className="mt-3 border-t border-gray-100 pt-3">
                  {(previews[c.id] as CampaignPreview).channel === 'EMAIL' ? (
                    <iframe
                      title={`preview-${c.id}`}
                      srcDoc={(previews[c.id] as CampaignPreview).html}
                      className="h-96 w-full rounded-lg border border-gray-200"
                    />
                  ) : (
                    <div className="mx-auto max-w-xs rounded-2xl rounded-bl-sm bg-green-100 p-3 text-sm text-gray-800">
                      <p className="font-mono text-xs text-gray-500">{(previews[c.id] as CampaignPreview).templateSid}</p>
                      <pre className="mt-1 whitespace-pre-wrap font-sans text-sm">
                        {JSON.stringify((previews[c.id] as CampaignPreview).variables, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </main>
    </AdminShell>
  )
}
