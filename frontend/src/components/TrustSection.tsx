function ShieldIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"
        fill="currentColor"
        opacity="0.15"
      />
      <path
        d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M9 12l2 2 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="15.5" r="1.4" fill="currentColor" />
    </svg>
  )
}

const TONE_CLASSES = {
  red: 'bg-red-600 shadow-red-600/30',
  purple: 'bg-purple-700 shadow-purple-700/30',
}

interface Feature {
  icon: 'shield' | 'lock'
  tone: keyof typeof TONE_CLASSES
  label: string
}

const FEATURES: Feature[] = [
  { icon: 'shield', tone: 'red', label: 'Perfiles verificados' },
  { icon: 'lock', tone: 'purple', label: 'Privacidad protegida' },
  { icon: 'shield', tone: 'purple', label: 'Bloquea y reporta' },
  { icon: 'lock', tone: 'red', label: 'Moderación 24/7' },
]

export function TrustSection() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:px-8">
      <div className="grid grid-cols-1 items-center gap-16 lg:grid-cols-2">
        <div>
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-b from-red-500 to-red-700 text-white shadow-lg shadow-red-600/40">
            <LockIcon />
          </div>
          <p className="mt-6 text-xl font-bold text-gray-900">Tu seguridad es nuestra prioridad</p>
          <h2 className="mt-1 text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
            Conecta con confianza
          </h2>
          <p className="mt-5 max-w-sm text-gray-600">
            Implementamos herramientas y procesos para que tengas el control de tu experiencia y te
            sientas siempre seguro.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-x-8 gap-y-10">
          {FEATURES.map((feature) => (
            <div key={feature.label} className="flex flex-col items-center text-center">
              <div
                className={`flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg ${TONE_CLASSES[feature.tone]}`}
              >
                {feature.icon === 'shield' ? <ShieldIcon /> : <LockIcon />}
              </div>
              <p className="mt-3 text-base font-bold text-gray-900">{feature.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
