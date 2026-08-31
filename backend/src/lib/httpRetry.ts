/**
 * Un 429/5xx de un proveedor externo es temporal — se reintenta en el
 * siguiente tick en vez de darse por vencido. Cualquier otra cosa (4xx
 * distinto de 429: payload rechazado, credencial inválida) es terminal. Ante
 * un error de forma desconocida (ej. la red se cayó, ni siquiera hubo
 * respuesta HTTP), es más seguro reintentar que perder el envío en silencio.
 *
 * Compartido entre campaignSender.ts y npcHandoffScheduler.ts — los dos
 * llaman a un proveedor externo desde una cola durable con la misma
 * filosofía de reintento.
 */
export function isRetryable(err: unknown): boolean {
  if (err && typeof err === "object") {
    const status = (err as { statusCode?: unknown }).statusCode ?? (err as { status?: unknown }).status;
    if (typeof status === "number") return status === 429 || status >= 500;
  }
  return true;
}
