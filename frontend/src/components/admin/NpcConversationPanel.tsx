import { Badge } from './ui'

// Compartido entre UsersPage.tsx (ficha de una cuenta) y
// NpcConversationsPage.tsx (lista de quién habla con un personaje) — mismo
// panel expandible en los dos lugares, alimentado por
// GET /admin/users/:id/npc-conversations en ambos casos.

export interface NpcConversationMessage {
  id: string
  fromNpc: boolean
  body: string
  translatedBody: string | null
  createdAt: string
}

export interface NpcConversation {
  npcName: string
  trust: number
  interest: number
  comfort: number
  summary: string | null
  keyFacts: string[]
  promises: string[]
  lastSummaryFailed: boolean
  phoneSharedAt: string | null
  updatedAt: string
  messages: NpcConversationMessage[]
}

export function formatDate(value: string | null): string {
  if (!value) return '—'
  return new Date(value).toLocaleDateString()
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString()
}

function LevelBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-gray-600">{label}</span>
        <span className="font-bold text-gray-800">{value}</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

export function NpcConversationPanel({ state }: { state: NpcConversation[] | 'loading' | 'error' }) {
  if (state === 'loading') {
    return <p className="mt-3 border-t border-gray-100 pt-3 text-sm text-gray-500">Cargando conversación...</p>
  }
  if (state === 'error') {
    return (
      <p className="mt-3 border-t border-gray-100 pt-3 text-sm text-red-600">
        No se pudo cargar la conversación con el bot.
      </p>
    )
  }
  if (state.length === 0) {
    return (
      <p className="mt-3 border-t border-gray-100 pt-3 text-sm text-gray-500">
        Todavía no tiene conversación con el personaje destacado.
      </p>
    )
  }

  return (
    <div className="mt-3 flex flex-col gap-4 border-t border-gray-100 pt-3">
      {state.map((conversation, index) => (
        <div key={index}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-gray-900">Con {conversation.npcName}</p>
            <div className="flex flex-wrap gap-1.5">
              {conversation.lastSummaryFailed && (
                <Badge tone="pending">⚠️ El último resumen de la IA falló</Badge>
              )}
              {conversation.phoneSharedAt && (
                <Badge tone="done">Número compartido {formatDate(conversation.phoneSharedAt)}</Badge>
              )}
            </div>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-3">
            <LevelBar label="Confianza" value={conversation.trust} />
            <LevelBar label="Interés" value={conversation.interest} />
            <LevelBar label="Cercanía" value={conversation.comfort} />
          </div>

          {conversation.summary && (
            <p className="mt-2 rounded-lg bg-gray-50 p-2.5 text-xs text-gray-700">{conversation.summary}</p>
          )}

          {(conversation.keyFacts.length > 0 || conversation.promises.length > 0) && (
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {conversation.keyFacts.length > 0 && (
                <div>
                  <p className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                    Datos que recuerda
                  </p>
                  <ul className="mt-1 list-disc pl-4 text-xs text-gray-600">
                    {conversation.keyFacts.map((fact, i) => (
                      <li key={i}>{fact}</li>
                    ))}
                  </ul>
                </div>
              )}
              {conversation.promises.length > 0 && (
                <div>
                  <p className="text-[0.68rem] font-bold tracking-widest text-gray-400 uppercase">
                    Promesas pendientes
                  </p>
                  <ul className="mt-1 list-disc pl-4 text-xs text-gray-600">
                    {conversation.promises.map((promise, i) => (
                      <li key={i}>{promise}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="mt-3 max-h-72 overflow-y-auto rounded-lg bg-gray-50 p-2">
            {conversation.messages.length === 0 ? (
              <p className="p-2 text-xs text-gray-400">Sin mensajes todavía.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {conversation.messages.map((message) => (
                  <div key={message.id} className={`flex ${message.fromNpc ? 'justify-start' : 'justify-end'}`}>
                    <div
                      className={`max-w-[80%] rounded-xl px-3 py-1.5 text-xs ${
                        message.fromNpc ? 'bg-white text-gray-800 shadow-sm' : 'bg-brand-500 text-white'
                      }`}
                    >
                      <p>{message.body}</p>
                      <p className={`mt-0.5 text-[10px] ${message.fromNpc ? 'text-gray-400' : 'text-white/70'}`}>
                        {formatDateTime(message.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
