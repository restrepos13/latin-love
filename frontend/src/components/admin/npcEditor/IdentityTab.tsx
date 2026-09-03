import { InterestPicker } from '../../InterestPicker'
import { INTENTION_OPTIONS } from '../../../lib/intentions'
import { LANGUAGES } from '../../../lib/languages'
import { COUNTRIES } from '../../../lib/countries'
import { Field, Section, inputClass, type TabProps } from './shared'
import i18n from '../../../i18n'

// El panel de admin no tiene selector de idioma (siempre español), así que
// acá se resuelve la clave directo contra el idioma "es" en vez de usar el
// hook useTranslation (que seguiría el idioma elegido por quien esté logueado).
function esLabel(key: string): string {
  return i18n.t(key, { lng: 'es' })
}

export function IdentityTab({ draft, update }: TabProps) {
  function toggleIntention(value: (typeof INTENTION_OPTIONS)[number]['value']) {
    const next = draft.intentions.includes(value)
      ? draft.intentions.filter((item) => item !== value)
      : [...draft.intentions, value]
    update('intentions', next)
  }

  function toggleOtherLanguage(code: string) {
    const next = draft.otherLanguages.includes(code)
      ? draft.otherLanguages.filter((item) => item !== code)
      : [...draft.otherLanguages, code]
    update('otherLanguages', next)
  }

  return (
    <div>
      <Section title="Datos básicos">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nombre">
            <input
              required
              value={draft.name}
              onChange={(event) => update('name', event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Fecha de nacimiento">
            <input
              type="date"
              required
              value={draft.birthdate}
              onChange={(event) => update('birthdate', event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Género">
            <select
              value={draft.gender}
              onChange={(event) => update('gender', event.target.value as typeof draft.gender)}
              className={inputClass}
            >
              <option value="FEMALE">Femenino</option>
              <option value="MALE">Masculino</option>
              <option value="TRANS">Trans</option>
              <option value="OTHER">Otro</option>
            </select>
          </Field>
          <Field label="Estado">
            <select
              value={draft.active ? 'active' : 'inactive'}
              onChange={(event) => update('active', event.target.value === 'active')}
              className={inputClass}
            >
              <option value="active">Activo — visible en discovery y responde</option>
              <option value="inactive">Inactivo — pausado, no aparece ni responde</option>
            </select>
          </Field>
          <Field label="País">
            {/* Antes era texto libre, validado contra una lista interna de
                nombres exactos que nunca se mostraba — cualquier país escrito
                a mano (mayúsculas distintas, sin tilde, en inglés) fallaba con
                "País no reconocido" sin pista de qué se esperaba. El <select>
                hace que el valor siempre coincida, igual que Idioma principal. */}
            <select
              value={draft.country}
              onChange={(event) => update('country', event.target.value)}
              className={inputClass}
            >
              <option value="">Sin especificar</option>
              {COUNTRIES.map((country) => (
                <option key={country.code} value={country.name}>
                  {country.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Ciudad">
            <input
              value={draft.city}
              onChange={(event) => update('city', event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label="Bio (la que ve cualquier usuario en su perfil)">
          <textarea
            rows={2}
            value={draft.bio}
            onChange={(event) => update('bio', event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Intereses">
          <InterestPicker
            interestIds={draft.interestIds}
            customTags={draft.customTags}
            onChange={(interestIds, customTags) => {
              update('interestIds', interestIds)
              update('customTags', customTags)
            }}
          />
        </Field>
      </Section>

      <Section
        title="Intenciones e idiomas"
        hint="Se usan para calcular afinidad con usuarios reales — antes no estaban expuestas en este formulario."
      >
        <Field label="¿Qué busca en la app?">
          <div className="flex flex-wrap gap-2">
            {INTENTION_OPTIONS.map((option) => {
              const selected = draft.intentions.includes(option.value)
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleIntention(option.value)}
                  className={`rounded-full border px-3 py-1 text-sm ${
                    selected
                      ? 'border-brand-500 bg-brand-500 text-white'
                      : 'border-gray-300 text-gray-600 hover:border-brand-400'
                  }`}
                >
                  {option.icon} {esLabel(option.titleKey)}
                </button>
              )
            })}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Idioma principal">
            <select
              value={draft.primaryLanguage}
              onChange={(event) => {
                const code = event.target.value
                update('primaryLanguage', code)
                update(
                  'otherLanguages',
                  draft.otherLanguages.filter((item) => item !== code)
                )
              }}
              className={inputClass}
            >
              <option value="">Sin especificar</option>
              {LANGUAGES.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Otros idiomas">
            <div className="flex flex-wrap gap-3 pt-2">
              {LANGUAGES.filter((language) => language.code !== draft.primaryLanguage).map((language) => (
                <label key={language.code} className="flex items-center gap-1 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={draft.otherLanguages.includes(language.code)}
                    onChange={() => toggleOtherLanguage(language.code)}
                  />
                  {language.name}
                </label>
              ))}
            </div>
          </Field>
        </div>
      </Section>
    </div>
  )
}
