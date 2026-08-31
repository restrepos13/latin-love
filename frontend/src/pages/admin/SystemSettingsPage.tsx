import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { AdminShell } from '../../components/admin/AdminShell'
import { Card, PageHeader } from '../../components/admin/ui'
import { api } from '../../lib/api'

interface SettingDefinition {
  key: string
  type: 'boolean' | 'string' | 'number'
  group: string
  label: string
  description: string
  defaultValue: string
  min?: number
  max?: number
}

interface SettingValue {
  key: string
  value: string
  isDefault: boolean
  updatedAt: string | null
  updatedBy: string | null
}

interface SettingsResponse {
  definitions: SettingDefinition[]
  values: SettingValue[]
}

export function SystemSettingsPage() {
  const [definitions, setDefinitions] = useState<SettingDefinition[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState<Record<string, SettingValue>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function apply(data: SettingsResponse) {
    setDefinitions(data.definitions)
    setValues(Object.fromEntries(data.values.map((v) => [v.key, v.value])))
    setSaved(Object.fromEntries(data.values.map((v) => [v.key, v])))
  }

  useEffect(() => {
    api
      .get<SettingsResponse>('/admin/settings')
      .then((res) => apply(res.data))
      .catch(() => setError('No se pudo cargar la configuración.'))
      .finally(() => setIsLoading(false))
  }, [])

  // Solo se manda lo que cambió: enviar todo reescribiría filas que nadie tocó
  // y ensuciaría el rastro de "quién cambió qué".
  const dirtyKeys = definitions
    .filter((definition) => values[definition.key] !== saved[definition.key]?.value)
    .map((definition) => definition.key)

  async function save() {
    if (dirtyKeys.length === 0 || isSaving) return
    setIsSaving(true)
    setError(null)
    setNotice(null)
    try {
      const updates = Object.fromEntries(dirtyKeys.map((key) => [key, values[key]]))
      const { data } = await api.put<SettingsResponse>('/admin/settings', { updates })
      apply(data)
      setNotice('Configuración guardada. Los cambios se aplican en unos segundos.')
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      setError(message ?? 'No se pudo guardar.')
    } finally {
      setIsSaving(false)
    }
  }

  const groups = [...new Set(definitions.map((definition) => definition.group))]

  return (
    <AdminShell>
      <main className="mx-auto w-full max-w-3xl px-5 py-7">
        <PageHeader
          title="Configuración"
          description="Cambios que se aplican sin desplegar ni reiniciar nada. Úsalos para reaccionar a un problema en el momento."
          actions={
            <button
              type="button"
              onClick={() => void save()}
              disabled={dirtyKeys.length === 0 || isSaving}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {isSaving
                ? 'Guardando...'
                : dirtyKeys.length > 0
                  ? `Guardar ${dirtyKeys.length} cambio${dirtyKeys.length > 1 ? 's' : ''}`
                  : 'Sin cambios'}
            </button>
          }
        />

        {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {notice && (
          <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{notice}</p>
        )}

        {isLoading ? (
          <p className="mt-6 text-sm text-gray-500">Cargando...</p>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            {groups.map((group) => (
              <Card key={group} title={group}>
                <div className="flex flex-col divide-y divide-gray-100">
                  {definitions
                    .filter((definition) => definition.group === group)
                    .map((definition) => {
                      const value = values[definition.key] ?? definition.defaultValue
                      const record = saved[definition.key]
                      const isDirty = value !== record?.value

                      return (
                        <div
                          key={definition.key}
                          className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-gray-900">
                              {definition.label}
                              {isDirty && (
                                <span className="ml-2 text-xs font-medium text-amber-600">
                                  sin guardar
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 text-xs text-gray-500">{definition.description}</p>
                            {record && !record.isDefault && record.updatedBy && (
                              <p className="mt-1 text-xs text-gray-400">
                                Cambiado por {record.updatedBy}
                              </p>
                            )}
                          </div>

                          <div className="shrink-0">
                            {definition.type === 'boolean' ? (
                              <button
                                type="button"
                                role="switch"
                                aria-checked={value === 'true'}
                                aria-label={definition.label}
                                onClick={() =>
                                  setValues((current) => ({
                                    ...current,
                                    [definition.key]: value === 'true' ? 'false' : 'true',
                                  }))
                                }
                                className={`relative h-7 w-12 rounded-full transition ${
                                  value === 'true' ? 'bg-emerald-500' : 'bg-gray-300'
                                }`}
                              >
                                <span
                                  className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${
                                    value === 'true' ? 'left-6' : 'left-1'
                                  }`}
                                />
                              </button>
                            ) : (
                              <input
                                type={definition.type === 'number' ? 'number' : 'text'}
                                value={value}
                                min={definition.min}
                                max={definition.max}
                                onChange={(event) =>
                                  setValues((current) => ({
                                    ...current,
                                    [definition.key]: event.target.value,
                                  }))
                                }
                                className="w-56 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                              />
                            )}
                          </div>
                        </div>
                      )
                    })}
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>
    </AdminShell>
  )
}
