import { useTranslation } from 'react-i18next'
import { intentionTitle } from '../lib/intentions'
import { LANGUAGES } from '../lib/languages'
import { tagColorClass, tagEmoji } from '../lib/interestStyles'
import type { Candidate } from '../types'
import type { TFunction } from 'i18next'

function localizedLanguageName(code: string, t: TFunction): string {
  return LANGUAGES.some((language) => language.code === code) ? t(`common:languageNames.${code}`) : code
}

export function WhyYouSeeThisCard({ candidate }: { candidate: Candidate }) {
  const { t } = useTranslation('discover')
  const sharedIntentionLabel = candidate.sharedIntentions[0]
    ? intentionTitle(candidate.sharedIntentions[0], t)
    : null
  const sharedLanguageLabel = candidate.sharedLanguages[0]
    ? localizedLanguageName(candidate.sharedLanguages[0], t)
    : null
  const hasNothingInCommon =
    candidate.sharedInterests.length === 0 && !sharedIntentionLabel && !sharedLanguageLabel

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <p className="text-lg font-bold text-gray-900">{t('whyYouSeeThis.title')}</p>

      {candidate.sharedInterests.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">
            {t('whyYouSeeThis.commonInterests')}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {candidate.sharedInterests.map((interest) => (
              <span
                key={interest}
                className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium text-white ${tagColorClass(interest)}`}
              >
                <span aria-hidden>{tagEmoji(interest)}</span>
                {interest}
              </span>
            ))}
          </div>
        </div>
      )}

      {sharedIntentionLabel && (
        <p className="mt-3 text-sm text-gray-600">
          {t('whyYouSeeThis.similarGoal')} <span className="font-semibold text-gray-900">{sharedIntentionLabel}</span>
        </p>
      )}
      {sharedLanguageLabel && (
        <p className="mt-1 text-sm text-gray-600">
          {t('whyYouSeeThis.sharedLanguage')} <span className="font-semibold text-gray-900">{sharedLanguageLabel}</span>
        </p>
      )}

      {hasNothingInCommon && (
        <p className="mt-3 text-sm text-gray-500">
          {t('whyYouSeeThis.nothingInCommon')}
        </p>
      )}
    </div>
  )
}
