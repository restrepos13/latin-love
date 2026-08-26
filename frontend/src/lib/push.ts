import { api } from './api'

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported'

export function isPushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window
}

export function getPushPermissionState(): PushPermissionState {
  if (!isPushSupported()) return 'unsupported'
  return Notification.permission
}

// El navegador exige la clave VAPID como Uint8Array respaldado por un
// ArrayBuffer real (no como el string base64url que devuelve el backend) —
// conversión estándar del Push API. Se construye con `new Uint8Array(length)`
// en vez de Uint8Array.from(...) porque ese respaldo concreto es justo lo que
// TypeScript exige para que sea asignable a BufferSource.
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const output = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i++) {
    output[i] = rawData.charCodeAt(i)
  }
  return output
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  return (await navigator.serviceWorker.getRegistration('/sw.js')) ?? navigator.serviceWorker.register('/sw.js')
}

export async function subscribeToPush(): Promise<boolean> {
  if (!isPushSupported()) return false

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return false

  const registration = await getRegistration()
  const { data } = await api.get<{ publicKey: string }>('/push/vapid-public-key')

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    // Un Uint8Array siempre es un BufferSource válido en tiempo real — el cast
    // es solo por un desajuste de tipos entre Uint8Array<ArrayBufferLike> y
    // BufferSource en la versión de lib.dom.d.ts que usa este proyecto.
    applicationServerKey: urlBase64ToUint8Array(data.publicKey) as BufferSource,
  })

  const json = subscription.toJSON()
  await api.post('/push/subscribe', {
    endpoint: json.endpoint,
    keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth },
  })

  return true
}

export async function unsubscribeFromPush(): Promise<void> {
  if (!isPushSupported()) return
  const registration = await navigator.serviceWorker.getRegistration('/sw.js')
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return

  await api.post('/push/unsubscribe', { endpoint: subscription.endpoint })
  await subscription.unsubscribe()
}
