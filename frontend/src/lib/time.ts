const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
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
    return date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
  }

  return date.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
}
