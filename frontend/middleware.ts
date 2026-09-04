import { geolocation, next } from '@vercel/functions'
import { languageForCountry } from './src/lib/geoLanguageMap.ts'

// Corre en el edge de Vercel, antes de que la SPA cargue — es el único lugar
// donde existe la ubicación real de quien visita (el navegador nunca la
// expone salvo que la persona la comparta a propósito). Nunca decide el
// idioma final por su cuenta: solo deja una "primera sugerencia" en una
// cookie, que el detector de i18next (ver src/i18n/index.ts) mira SOLO
// cuando todavía no hay nada en localStorage. En cuanto la persona entra una
// vez (con el idioma que sea, sugerido o elegido a mano), localStorage manda
// para siempre — esto nunca vuelve a pisarlo, ni aunque viaje a otro país.
const GEO_LANG_COOKIE = 'latinlove-geo-lang'
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

export const config = {
  // Nunca corre sobre /assets (JS/CSS del build) ni sobre ningún archivo con
  // extensión (favicon.ico, manifest.json, sw.js) — solo sobre navegaciones
  // reales de la SPA, que es lo único donde importa la sugerencia de idioma.
  matcher: ['/((?!assets|.*\\..*).*)'],
}

export default function middleware(request: Request) {
  const cookieHeader = request.headers.get('cookie') ?? ''
  const alreadyHasSuggestion = cookieHeader
    .split(';')
    .some((pair) => pair.trim().startsWith(`${GEO_LANG_COOKIE}=`))

  if (alreadyHasSuggestion) return next()

  const { country } = geolocation(request)
  const suggestedLanguage = languageForCountry(country)

  // Sin país detectado (geolocalización no disponible, ej. en local) no se
  // pone cookie — se deja el fallback de siempre (español) intacto en vez de
  // inventar un idioma sin ninguna señal real.
  if (!suggestedLanguage) return next()

  return next({
    headers: {
      'Set-Cookie': `${GEO_LANG_COOKIE}=${suggestedLanguage}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`,
    },
  })
}
