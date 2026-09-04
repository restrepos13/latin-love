import i18n from '../i18n'

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

// i18n.language en vez de un parámetro que cada llamador tendría que pasar —
// es un valor global (ver i18n/index.ts) que ya cambia solo con el selector
// de idioma, así que leerlo acá directo mantiene a los ~10 call sites de
// formatSmartTime/formatFullDate sin tener que enterarse de esto. El código
// de idioma de la app (ej. "ckb", "prs") se usa tal cual como locale de
// Intl — son subetiquetas BCP-47 válidas aunque el navegador no tenga datos
// de formato completos para todas, así que en el peor caso cae a un formato
// razonable en vez de tirar un error.
function currentLocale(): string {
  return i18n.language || 'es'
}

// Menos de 1 hora: "Xm". Mismo día: "HH:MM". Más viejo: fecha corta.
export function formatSmartTime(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()

  if (diffMs < HOUR_MS) {
    const minutes = Math.max(0, Math.floor(diffMs / MINUTE_MS))
    return `${minutes}m`
  }

  if (isSameDay(date, now)) {
    return date.toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit', hour12: false })
  }

  return date.toLocaleDateString(currentLocale(), { day: 'numeric', month: 'short' })
}

// Fecha completa, sin hora — "miembro desde", "última actualización", etc.
// Reemplaza los toLocaleDateString() sueltos que había en varias páginas,
// cada uno fijo en el locale por defecto del navegador (nunca el idioma de
// UI elegido en la app).
export function formatFullDate(iso: string): string {
  return new Date(iso).toLocaleDateString(currentLocale(), { day: 'numeric', month: 'long', year: 'numeric' })
}
