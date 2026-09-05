import { useMemo, useState } from 'react'
import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import worldTopology from 'world-atlas/countries-110m.json'
import { findCountryByName } from '../../lib/countries'
import { COUNTRY_ALPHA2_TO_TOPOJSON_ID } from '../../lib/countryIsoNumeric'
import { GENDER_LABELS, INTENTION_LABELS } from '../../lib/analyticsLabels'
import { api } from '../../lib/api'
import type { CountryDetail, Gender } from '../../types'

// Cargado una sola vez (este archivo entero se carga bajo demanda, ver el
// React.lazy en AnalyticsPage.tsx — así el mapa mundi con sus ~130KB de
// datos geográficos nunca pesa en el bundle principal que descarga
// cualquier persona real de la app, solo quien entra a este panel).
const worldFeatures = feature(
  worldTopology as unknown as Topology,
  (worldTopology as unknown as Topology).objects.countries as GeometryCollection
).features

const WIDTH = 800
const HEIGHT = 420
const projection = geoNaturalEarth1().fitSize([WIDTH, HEIGHT], { type: 'FeatureCollection', features: worldFeatures })
const pathGenerator = geoPath(projection)

const EMPTY_FILL = '#e5e7eb' // gray-200, sin datos
const MIN_FILL = [253, 226, 226] // rojo-100 aprox, valor más bajo con datos
const MAX_FILL = [225, 29, 72] // brand-600 (rosa/rojo de marca), valor más alto

function interpolateColor(t: number): string {
  const [r1, g1, b1] = MIN_FILL
  const [r2, g2, b2] = MAX_FILL
  const r = Math.round(r1 + (r2 - r1) * t)
  const g = Math.round(g1 + (g2 - g1) * t)
  const b = Math.round(b1 + (b2 - b1) * t)
  return `rgb(${r}, ${g}, ${b})`
}

function MiniBarList({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-gray-600">{row.label}</span>
            <span className="tabular-nums text-gray-500">{row.value}</span>
          </div>
          <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(row.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function WorldMapCard({
  data,
  featuredNpcByCountry,
}: {
  data: { country: string; count: number }[]
  featuredNpcByCountry: { country: string; messageCount: number; userCount: number }[]
}) {
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [detail, setDetail] = useState<CountryDetail | 'loading' | 'error' | null>(null)

  const { countByTopoId, maxCount, nameByTopoId } = useMemo(() => {
    const countByTopoId = new Map<string, number>()
    const nameByTopoId = new Map<string, string>()
    for (const row of data) {
      const alpha2 = findCountryByName(row.country)?.code
      const topoId = alpha2 ? COUNTRY_ALPHA2_TO_TOPOJSON_ID[alpha2] : undefined
      if (!topoId) continue
      countByTopoId.set(topoId, (countByTopoId.get(topoId) ?? 0) + row.count)
      nameByTopoId.set(topoId, row.country)
    }
    const maxCount = Math.max(...countByTopoId.values(), 1)
    return { countByTopoId, maxCount, nameByTopoId }
  }, [data])

  async function selectCountry(name: string) {
    setSelectedName(name)
    setDetail('loading')
    try {
      const { data } = await api.get<CountryDetail>('/admin/analytics/country', { params: { name } })
      setDetail(data)
    } catch {
      setDetail('error')
    }
  }

  const activityCount = selectedName ? data.find((r) => r.country === selectedName)?.count ?? 0 : 0
  const npcRow = selectedName ? featuredNpcByCountry.find((r) => r.country === selectedName) : undefined

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full lg:flex-1"
        role="img"
        aria-label="Mapa de actividad por país"
      >
        {worldFeatures.map((f, index) => {
          const topoId = String(f.id)
          const count = countByTopoId.get(topoId)
          const name = nameByTopoId.get(topoId)
          const fill = count ? interpolateColor(count / maxCount) : EMPTY_FILL
          return (
            <path
              // Un puñado de territorios en disputa vienen sin id en el atlas
              // (topoId sería literalmente "undefined" para varios a la vez) —
              // el índice como respaldo evita keys duplicadas en React.
              key={f.id != null ? topoId : `no-id-${index}`}
              d={pathGenerator(f) ?? undefined}
              fill={fill}
              stroke={name === selectedName ? '#e11d48' : '#ffffff'}
              strokeWidth={name === selectedName ? 1.5 : 0.5}
              className={name ? 'cursor-pointer transition-opacity hover:opacity-75' : undefined}
              onClick={name && count ? () => void selectCountry(name) : undefined}
            >
              {name && count ? <title>{`${name}: ${count}`}</title> : null}
            </path>
          )
        })}
      </svg>

      <div className="w-full shrink-0 lg:w-72">
        {!selectedName && (
          <p className="rounded-lg bg-gray-50 p-4 text-center text-sm text-gray-400">
            Clic en un país con color para ver sus métricas.
          </p>
        )}

        {selectedName && (
          <div className="rounded-lg border border-gray-200 p-4">
            <p className="font-bold text-gray-900">{selectedName}</p>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-gray-500">
              <p>
                Actividad: <span className="font-semibold text-gray-700">{activityCount}</span>
              </p>
              {npcRow && (
                <p>
                  Con María José: <span className="font-semibold text-gray-700">{npcRow.messageCount}</span>
                </p>
              )}
            </div>

            {detail === 'loading' && <p className="mt-3 text-xs text-gray-400">Cargando detalle...</p>}
            {detail === 'error' && <p className="mt-3 text-xs text-red-600">No se pudo cargar el detalle.</p>}
            {detail && detail !== 'loading' && detail !== 'error' && (
              <div className="mt-3 flex flex-col gap-3 border-t border-gray-100 pt-3">
                <p className="text-xs text-gray-500">
                  {detail.totalProfiles} perfil{detail.totalProfiles === 1 ? '' : 'es'} en total.
                </p>
                {detail.gender.length > 0 && (
                  <div>
                    <p className="text-[0.65rem] font-bold tracking-widest text-gray-400 uppercase">Género</p>
                    <div className="mt-1">
                      <MiniBarList
                        rows={detail.gender.map((row) => ({
                          label: GENDER_LABELS[row.gender as Gender] ?? row.gender,
                          value: row.count,
                        }))}
                      />
                    </div>
                  </div>
                )}
                {detail.intentions.length > 0 && (
                  <div>
                    <p className="text-[0.65rem] font-bold tracking-widest text-gray-400 uppercase">Qué buscan</p>
                    <div className="mt-1">
                      <MiniBarList
                        rows={detail.intentions.map((row) => ({
                          label: INTENTION_LABELS[row.intention] ?? row.intention,
                          value: row.count,
                        }))}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
