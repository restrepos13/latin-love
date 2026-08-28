import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { Navbar } from '../components/Navbar'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import { NpcMetricsPanel } from '../components/admin/NpcMetricsPanel'
import { RoleCapabilitiesCard } from '../components/admin/RoleCapabilitiesCard'
import type { BannedWord, NpcMetrics, NpcSummary, Report, ReportsResponse } from '../types'

function formatDate(value: string | null): string {
  if (!value) return 'Nunca'
  return new Date(value).toLocaleString()
}

export function AdminPage() {
  const user = useAuthStore((state) => state.user)
  const isDev = user?.role === 'DEV'

  const [npcs, setNpcs] = useState<NpcSummary[]>([])
  const [isLoadingNpcs, setIsLoadingNpcs] = useState(true)
  const [expandedMetricsId, setExpandedMetricsId] = useState<string | null>(null)
  const [metricsCache, setMetricsCache] = useState<Record<string, NpcMetrics>>({})

  const [reports, setReports] = useState<Report[]>([])
  const [isLoadingReports, setIsLoadingReports] = useState(true)
  const [reportsPage, setReportsPage] = useState(1)
  const [reportsHasMore, setReportsHasMore] = useState(false)

  const [bannedWords, setBannedWords] = useState<BannedWord[]>([])
  const [newTerm, setNewTerm] = useState('')

  function loadReports(page = 1) {
    setIsLoadingReports(true)
    api
      .get<ReportsResponse>('/admin/reports', { params: { page } })
      .then((res) => {
        setReports((current) => (page === 1 ? res.data.items : [...current, ...res.data.items]))
        setReportsHasMore(res.data.hasMore)
        setReportsPage(page)
      })
      .finally(() => setIsLoadingReports(false))
  }

  function loadNpcs() {
    setIsLoadingNpcs(true)
    api
      .get<NpcSummary[]>('/admin/npcs')
      .then((res) => setNpcs(res.data))
      .finally(() => setIsLoadingNpcs(false))
  }

  useEffect(() => {
    loadReports()
    loadNpcs()
  }, [])

  const featuredNpcs = npcs.filter((npc) => npc.matchBehavior === 'FEATURED_MATCH')
  const decorativeNpcs = npcs.filter((npc) => npc.matchBehavior === 'DECORATIVE_REJECT')

  function toggleMetrics(id: string) {
    setExpandedMetricsId((current) => (current === id ? null : id))
  }

  useEffect(() => {
    if (!isDev) return
    api.get<BannedWord[]>('/admin/banned-words').then((res) => setBannedWords(res.data))
  }, [isDev])

  // Estas tres actualizan el estado local en vez de volver a pedir toda la
  // lista de reportes — con cientos/miles de reportes, refrescar todo por
  // cada clic individual es un desperdicio; la fila que cambió es la única
  // que necesita reflejar el cambio.
  async function resolveReport(id: string) {
    await api.post(`/admin/reports/${id}/resolve`)
    setReports((current) => current.map((r) => (r.id === id ? { ...r, status: 'REVIEWED' } : r)))
  }

  async function suspendUser(userId: string) {
    if (!window.confirm('¿Suspender esta cuenta? El usuario no podrá volver a iniciar sesión.')) return
    try {
      const { data } = await api.post<{ suspendedAt: string }>(`/admin/users/${userId}/suspend`)
      setReports((current) =>
        current.map((r) =>
          r.targetUser.id === userId ? { ...r, targetUser: { ...r.targetUser, suspendedAt: data.suspendedAt } } : r
        )
      )
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      window.alert(message ?? 'No se pudo suspender la cuenta.')
    }
  }

  async function unsuspendUser(userId: string) {
    await api.post(`/admin/users/${userId}/unsuspend`)
    setReports((current) =>
      current.map((r) =>
        r.targetUser.id === userId ? { ...r, targetUser: { ...r.targetUser, suspendedAt: null } } : r
      )
    )
  }

  async function addBannedWord(event: FormEvent) {
    event.preventDefault()
    const term = newTerm.trim()
    if (!term) return
    const { data } = await api.post<BannedWord>('/admin/banned-words', { term })
    setBannedWords((current) => [...current, data])
    setNewTerm('')
  }

  async function removeBannedWord(id: string) {
    await api.delete(`/admin/banned-words/${id}`)
    setBannedWords((current) => current.filter((word) => word.id !== id))
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <h1 className="text-2xl font-extrabold text-brand-600">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">
          {isDev ? 'Acceso completo.' : 'Vista de monitoreo.'} Esta cuenta no interactúa con la app
          como un usuario normal.
        </p>

        <RoleCapabilitiesCard />

        <div className="mt-4 flex gap-3">
          <Link
            to="/admin/events"
            className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
          >
            📅 Eventos
          </Link>
        </div>

        {isDev && (
          <div className="mt-4 flex gap-3">
            <Link
              to="/admin/audit"
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
            >
              🩺 Diagnóstico con IA
            </Link>
            <Link
              to="/admin/ai-usage"
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
            >
              💳 Gasto de IA
            </Link>
            <Link
              to="/admin/bugs"
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
            >
              🐛 Errores y bugs
            </Link>
            <Link
              to="/admin/campaigns"
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
            >
              📣 Campañas
            </Link>
            <Link
              to="/admin/image-gen"
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
            >
              🖼️ Generar imágenes
            </Link>
          </div>
        )}

        <section className="mt-6">
          <h2 className="text-lg font-semibold text-gray-800">Personajes IA</h2>
          <p className="mt-1 text-sm text-gray-500">
            Un solo <strong>bot destacado</strong> hace match de verdad y conversa con todo el mundo. El{' '}
            <strong>pool de bots decorativos</strong> son perfiles de solo bio y fotos que siempre rechazan — se
            gestionan aparte, no acá.
          </p>

          {isLoadingNpcs && <p className="mt-2 text-gray-500">Cargando...</p>}

          <div className="mt-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold tracking-wide text-gray-500 uppercase">✨ Bot destacado</h3>
              {isDev && featuredNpcs.length === 0 && (
                <Link
                  to="/admin/npcs/new"
                  className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  + Crear el bot destacado
                </Link>
              )}
            </div>

            {!isLoadingNpcs && featuredNpcs.length === 0 && (
              <p className="mt-2 rounded-xl bg-white p-4 text-sm text-gray-500 shadow-sm">
                Todavía no existe — es el único personaje con el que los usuarios reales hacen match y chatean de
                verdad, así que conviene crear uno.
              </p>
            )}
            {featuredNpcs.length > 1 && (
              <p className="mt-2 rounded-lg bg-yellow-50 px-3 py-2 text-xs text-yellow-700">
                Hay {featuredNpcs.length} bots destacados a la vez — cada usuario terminará matcheando con el que
                le toque, no siempre el mismo. Si la idea es que todos hablen con la misma persona, deja solo uno.
              </p>
            )}

            {!isDev && (
              <ul className="mt-2 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
                {featuredNpcs.map((npc) => (
                  <li key={npc.id} className="flex flex-col gap-1 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-800">{npc.name ?? npc.email}</span>
                      <span className="text-xs text-gray-500">{npc.messageCount} mensajes enviados</span>
                    </div>
                    <p className="text-xs text-gray-500">
                      Creado: {formatDate(npc.createdAt)} · Última actividad: {formatDate(npc.lastActiveAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {isDev && featuredNpcs.length > 0 && (
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {featuredNpcs.map((npc) => (
                  <div key={npc.id} className="rounded-xl bg-white p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-gray-900">{npc.name ?? npc.email}</p>
                        {npc.archetype && <p className="text-xs text-brand-600">{npc.archetype}</p>}
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                          npc.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {npc.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-gray-500">
                      {npc.messageCount} mensajes · Última actividad: {formatDate(npc.lastActiveAt)}
                    </p>

                    <div className="mt-3 flex gap-4 border-t border-gray-100 pt-3">
                      <Link
                        to={`/admin/npcs/${npc.id}/edit`}
                        className="text-sm font-semibold text-brand-600 hover:text-brand-700"
                      >
                        Editar
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleMetrics(npc.id)}
                        className="text-sm font-semibold text-gray-600 hover:text-gray-800"
                      >
                        {expandedMetricsId === npc.id ? 'Ocultar métricas' : 'Ver métricas'}
                      </button>
                    </div>

                    {expandedMetricsId === npc.id && (
                      <div className="mt-3 border-t border-gray-100 pt-3">
                        <NpcMetricsPanel
                          npcId={npc.id}
                          cached={metricsCache[npc.id]}
                          onLoaded={(metrics) => setMetricsCache((current) => ({ ...current, [npc.id]: metrics }))}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {isDev && (
            <div className="mt-6 flex items-center justify-between rounded-xl bg-white p-4 shadow-sm">
              <div>
                <h3 className="text-sm font-bold tracking-wide text-gray-500 uppercase">🎭 Bots decorativos</h3>
                <p className="mt-1 text-sm text-gray-600">
                  {decorativeNpcs.length} en el pool — solo bio y fotos, aparecen en Descubrir/Explorar pero
                  siempre rechazan.
                </p>
              </div>
              <Link
                to="/admin/decorative-bots"
                className="shrink-0 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Gestionar pool →
              </Link>
            </div>
          )}
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-gray-800">Reportes</h2>
          {isLoadingReports && <p className="mt-2 text-gray-500">Cargando...</p>}
          {!isLoadingReports && reports.length === 0 && (
            <p className="mt-2 text-gray-500">No hay reportes.</p>
          )}
          <ul className="mt-3 divide-y divide-gray-200 rounded-xl bg-white shadow-sm">
            {reports.map((report) => (
              <li key={report.id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-800">
                    {report.reporter.email} reportó a {report.targetUser.email}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      report.status === 'PENDING'
                        ? 'bg-yellow-100 text-yellow-700'
                        : 'bg-green-100 text-green-700'
                    }`}
                  >
                    {report.status}
                  </span>
                </div>
                <p className="text-sm text-gray-600">{report.reason}</p>
                <div className="flex gap-3">
                  {report.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => resolveReport(report.id)}
                      className="text-sm font-semibold text-brand-600"
                    >
                      Marcar revisado
                    </button>
                  )}
                  {!report.targetUser.suspendedAt && (
                    <button
                      type="button"
                      onClick={() => suspendUser(report.targetUser.id)}
                      className="text-sm font-semibold text-red-600"
                    >
                      Suspender cuenta
                    </button>
                  )}
                  {report.targetUser.suspendedAt && (
                    <button
                      type="button"
                      onClick={() => unsuspendUser(report.targetUser.id)}
                      className="text-sm font-semibold text-green-600"
                    >
                      Reactivar cuenta
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {reportsHasMore && (
            <button
              type="button"
              onClick={() => loadReports(reportsPage + 1)}
              disabled={isLoadingReports}
              className="mt-3 text-sm font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-60"
            >
              {isLoadingReports ? 'Cargando...' : 'Cargar más reportes'}
            </button>
          )}
        </section>

        {isDev && (
          <section className="mt-8">
            <h2 className="text-lg font-semibold text-gray-800">Palabras prohibidas en el chat</h2>
            <p className="mt-1 text-sm text-gray-500">
              Cualquier mensaje que contenga uno de estos términos (o un número de teléfono) se
              bloquea antes de enviarse.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {bannedWords.map((word) => (
                <span
                  key={word.id}
                  className="flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700"
                >
                  {word.term}
                  <button
                    type="button"
                    onClick={() => removeBannedWord(word.id)}
                    className="text-gray-400 hover:text-gray-600"
                    aria-label={`Quitar ${word.term}`}
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <form onSubmit={addBannedWord} className="mt-3 flex gap-2">
              <input
                value={newTerm}
                onChange={(event) => setNewTerm(event.target.value)}
                placeholder="Nueva palabra o frase prohibida..."
                className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
              >
                Agregar
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  )
}
