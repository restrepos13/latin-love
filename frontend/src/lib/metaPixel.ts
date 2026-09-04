// Pixel de Meta (Facebook/Instagram Ads) — mide conversiones reales (no solo
// clics en el anuncio) para poder optimizar campañas y armar audiencias.
//
// Deliberadamente inofensivo sin configurar: mientras VITE_META_PIXEL_ID no
// exista (Vercel → Environment Variables), initMetaPixel() y
// trackMetaPixelEvent() no hacen nada — ni cargan el script de Meta ni
// rompen si alguien llama a un evento antes de tiempo. El día que llegue el
// Pixel ID real, se agrega esa variable y un redeploy alcanza — no hace
// falta tocar código de nuevo.
type FbqFn = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue?: unknown[][]
  push?: FbqFn
  loaded?: boolean
  version?: string
}

declare global {
  interface Window {
    fbq?: FbqFn
    _fbq?: FbqFn
  }
}

const PIXEL_ID = import.meta.env.VITE_META_PIXEL_ID as string | undefined

let initialized = false

// Réplica mínima del snippet oficial de Meta: crea window.fbq como una cola
// que encola llamadas mientras fbevents.js (cargado aparte, async) termina
// de bajar — así una llamada a trackMetaPixelEvent hecha justo al arrancar
// la app nunca se pierde, solo espera en la cola.
function ensureFbq(): FbqFn {
  if (window.fbq) return window.fbq
  const fbq: FbqFn = (...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args)
    else fbq.queue?.push(args)
  }
  fbq.queue = []
  fbq.loaded = true
  fbq.version = '2.0'
  fbq.push = fbq
  window.fbq = fbq
  window._fbq = fbq
  return fbq
}

export function initMetaPixel(): void {
  if (!PIXEL_ID || initialized) return
  initialized = true

  const fbq = ensureFbq()
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.appendChild(script)

  fbq('init', PIXEL_ID)
  fbq('track', 'PageView')
}

// eventName: usar los eventos estándar de Meta cuando aplique (ej.
// "CompleteRegistration") — Meta los reconoce automáticamente para reportes
// y optimización, a diferencia de un nombre inventado.
export function trackMetaPixelEvent(eventName: string, params?: Record<string, unknown>): void {
  if (!PIXEL_ID || !window.fbq) return
  window.fbq('track', eventName, params)
}
