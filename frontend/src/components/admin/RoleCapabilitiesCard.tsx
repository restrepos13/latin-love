const SHARED_CAPABILITIES = ['Ver y resolver reportes', 'Suspender y reactivar cuentas', 'Ver la lista de personajes IA (básica)']

const DEV_ONLY_CAPABILITIES = [
  'Crear y editar personajes IA con todo el detalle (personalidad, system prompt, etc.)',
  'Usar el asistente de sugerencias con IA para personajes',
  'Ver métricas de cada personaje',
  'Administrar las palabras prohibidas del chat',
  'Ver el registro de errores del servidor',
]

export function RoleCapabilitiesCard() {
  return (
    <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-bold tracking-wide text-gray-400 uppercase">Qué puede hacer cada rol</p>
      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <p className="text-sm font-semibold text-gray-700">Admin y Dev (ambos)</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {SHARED_CAPABILITIES.map((item) => (
              <li key={item} className="flex gap-1.5 text-xs text-gray-500">
                <span className="text-green-500">✓</span> {item}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-brand-600">Solo Dev</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {DEV_ONLY_CAPABILITIES.map((item) => (
              <li key={item} className="flex gap-1.5 text-xs text-gray-500">
                <span className="text-brand-500">✓</span> {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-3 text-xs text-gray-400">
        Ninguno de los dos roles puede usar la app como un usuario normal (swipes, chat, likes).
      </p>
    </div>
  )
}
