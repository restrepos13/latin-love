const STORAGE_KEY = 'latinlove-signup-source'

// Se captura una sola vez, la primera vez que alguien entra a la app en ese
// navegador — así el registro (que puede pasar minutos u horas después, tras
// los pasos de edad/email) sigue reflejando la fuente ORIGINAL de la visita,
// no la página donde estaba parado al momento de enviar el formulario.
export function captureSignupSource(): void {
  try {
    if (localStorage.getItem(STORAGE_KEY)) return

    const utmSource = new URLSearchParams(window.location.search).get('utm_source')
    let source: string
    if (utmSource) {
      source = utmSource.trim().slice(0, 100)
    } else if (document.referrer) {
      try {
        source = `referral:${new URL(document.referrer).hostname}`
      } catch {
        source = 'direct'
      }
    } else {
      source = 'direct'
    }

    localStorage.setItem(STORAGE_KEY, source)
  } catch {
    // localStorage puede fallar (modo privado, storage bloqueado) — sin
    // fuente guardada, el backend cae en su propio "direct" por defecto.
  }
}

export function getSignupSource(): string | undefined {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? undefined
  } catch {
    return undefined
  }
}
