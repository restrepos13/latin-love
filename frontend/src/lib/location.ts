import { countryCodeToFlagEmoji } from './flags'
import { findCountryByName } from './countries'

export function formatLocationLabel(
  country: string | null | undefined,
  city: string | null | undefined,
): string {
  if (!country) return ''
  const code = findCountryByName(country)?.code
  const flag = code ? `${countryCodeToFlagEmoji(code)} ` : ''
  return `${flag}${city ? `${city}, ${country}` : country}`
}
