import { useState } from 'react'
import type { Lifestyle } from '../../../types'
import { TagListEditor } from '../TagListEditor'
import { LIFE_GOAL_SUGGESTIONS, APP_GOAL_SUGGESTIONS } from '../npcSuggestionPools'
import { pickRandom } from '../../../lib/pickRandom'
import { Field, Section, inputClass, type TabProps } from './shared'

const DAY_OPTIONS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

export function LifeGoalsTab({ draft, update }: TabProps) {
  const [goalSuggestions] = useState(() => pickRandom(LIFE_GOAL_SUGGESTIONS, 6))
  const [appGoalSuggestions] = useState(() => pickRandom(APP_GOAL_SUGGESTIONS, 6))

  function updateLifestyle<K extends keyof Lifestyle>(key: K, value: Lifestyle[K]) {
    update('lifestyle', { ...draft.lifestyle, [key]: value })
  }

  function toggleDayOff(day: string) {
    const next = draft.lifestyle.daysOff.includes(day)
      ? draft.lifestyle.daysOff.filter((d) => d !== day)
      : [...draft.lifestyle.daysOff, day]
    updateLifestyle('daysOff', next)
  }

  return (
    <div>
      <Section
        title="Objetivos y proyectos de vida"
        hint="No existen solo para conversar — estas metas deben influir en conversaciones, prioridades y estado de ánimo."
      >
        <TagListEditor
          value={draft.lifeGoals}
          onChange={(next) => update('lifeGoals', next)}
          suggestions={goalSuggestions}
          maxTags={10}
          placeholder="Escribe una meta y presiona Enter..."
        />
      </Section>

      <Section
        title="Relación con la app"
        hint="Qué espera encontrar exactamente — distinto de las 'intenciones' de la pestaña Identidad, que se usan para calcular afinidad con usuarios reales. Esto es autoconocimiento del personaje."
      >
        <TagListEditor
          value={draft.appGoals}
          onChange={(next) => update('appGoals', next)}
          suggestions={appGoalSuggestions}
          maxTags={8}
          placeholder="Escribe qué busca y presiona Enter..."
        />
      </Section>

      <Section
        title="Estilo de vida y horarios"
        hint="Solo el cronotipo mueve algo real (la latencia de respuesta). El resto es para que las conversaciones se sientan consistentes con su rutina."
      >
        <div className="grid grid-cols-2 gap-4">
          <Field label="Horario laboral">
            <input
              value={draft.lifestyle.workSchedule}
              onChange={(event) => updateLifestyle('workSchedule', event.target.value)}
              placeholder="Ej: Lunes a viernes, 8am-5pm"
              className={inputClass}
            />
          </Field>
          <Field label="Horario de sueño">
            <input
              value={draft.lifestyle.sleepSchedule}
              onChange={(event) => updateLifestyle('sleepSchedule', event.target.value)}
              placeholder="Ej: 11pm-6am"
              className={inputClass}
            />
          </Field>
          <Field label="Cronotipo" hint="Esto sí afecta cuándo responde más rápido o más lento.">
            <select
              value={draft.lifestyle.chronotype}
              onChange={(event) => updateLifestyle('chronotype', event.target.value as Lifestyle['chronotype'])}
              className={inputClass}
            >
              <option value="flexible">Flexible</option>
              <option value="early_bird">Madrugador — responde rápido temprano en la mañana</option>
              <option value="night_owl">Nocturno — responde rápido de noche</option>
            </select>
          </Field>
          <Field label="Días libres">
            <div className="flex flex-wrap gap-2 pt-1">
              {DAY_OPTIONS.map((day) => (
                <label key={day} className="flex items-center gap-1 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={draft.lifestyle.daysOff.includes(day)}
                    onChange={() => toggleDayOff(day)}
                  />
                  {day.slice(0, 3)}
                </label>
              ))}
            </div>
          </Field>
        </div>
        <Field label="Rutinas y actividades recurrentes">
          <textarea
            rows={2}
            value={draft.lifestyle.routines}
            onChange={(event) => updateLifestyle('routines', event.target.value)}
            placeholder="Ej: Corre todas las mañanas, sale con amigas los jueves..."
            className={inputClass}
          />
        </Field>
      </Section>
    </div>
  )
}
