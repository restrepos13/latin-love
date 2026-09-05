import { useMemo, useState } from 'react'
import { geoNaturalEarth1, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import worldTopology from 'world-atlas/countries-110m.json'
import { findCountryByName } from '../../lib/countries'
import { COUNTRY_ALPHA2_TO_TOPOJSON_ID } from '../../lib/countryIsoNumeric'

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

export function WorldMapCard({ data }: { data: { country: string; count: number }[] }) {
  const [selected, setSelected] = useState<{ name: string; count: number } | null>(null)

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

  return (
    <div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img" aria-label="Mapa de actividad por país">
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
              stroke="#ffffff"
              strokeWidth={0.5}
              className={name ? 'cursor-pointer transition-opacity hover:opacity-75' : undefined}
              onClick={name && count ? () => setSelected({ name, count }) : undefined}
            >
              {name && count ? <title>{`${name}: ${count}`}</title> : null}
            </path>
          )
        })}
      </svg>
      <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
        <span>Clic en un país con color para ver el detalle.</span>
        {selected && (
          <span className="font-semibold text-gray-700">
            {selected.name}: <span className="tabular-nums">{selected.count}</span>
          </span>
        )}
      </div>
    </div>
  )
}
