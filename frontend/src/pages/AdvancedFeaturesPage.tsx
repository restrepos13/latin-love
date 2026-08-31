import { useNavigate } from 'react-router-dom'
import { AppShell } from '../components/AppShell'
import { useToastStore } from '../stores/toastStore'

interface AdvancedFeature {
  key: string
  icon: string
  iconBg: string
  title: string
  description: string
}

const FEATURES: AdvancedFeature[] = [
  {
    key: 'cupido-ia',
    icon: '💘',
    iconBg: 'bg-rose-600',
    title: 'Cupido IA',
    description: 'Analiza conexiones y te ayuda a conversar con autenticidad.',
  },
  {
    key: 'afinidad-cupido',
    icon: '✨',
    iconBg: 'bg-amber-500',
    title: 'Afinidad de Cupido',
    description: 'Descubre valores, intereses y planes en común.',
  },
  {
    key: 'planear-cita',
    icon: '🌙',
    iconBg: 'bg-blue-600',
    title: 'Planear una cita',
    description: 'Encuentra un lugar y activa cita segura.',
  },
  {
    key: 'conecta-sin-filtros',
    icon: '🎭',
    iconBg: 'bg-fuchsia-600',
    title: 'Conecta sin filtros',
    description: 'Conversaciones de tres minutos sin fotografías.',
  },
  {
    key: 'idiomas-traduccion',
    icon: 'Aa',
    iconBg: 'bg-purple-600',
    title: 'Idiomas y traducción',
    description: 'Conversa automáticamente en el idioma de cada persona.',
  },
  {
    key: 'seguridad-verificacion',
    icon: '🛡️',
    iconBg: 'bg-teal-500',
    title: 'Seguridad y verificación',
    description: 'Protege tu identidad y verifica tu perfil.',
  },
  {
    key: 'privacidad-viajes',
    icon: '🔒',
    iconBg: 'bg-yellow-500',
    title: 'Privacidad y viajes',
    description: 'Controla tu visibilidad o explora otra ciudad.',
  },
]

export function AdvancedFeaturesPage() {
  const navigate = useNavigate()
  const pushToast = useToastStore((state) => state.push)

  function handleFeatureClick(feature: AdvancedFeature) {
    if (feature.key === 'cupido-ia') {
      navigate('/cupido-ia')
      return
    }
    if (feature.key === 'afinidad-cupido') {
      navigate('/afinidad-cupido')
      return
    }
    if (feature.key === 'idiomas-traduccion') {
      navigate('/idiomas')
      return
    }
    if (feature.key === 'privacidad-viajes') {
      navigate('/privacidad')
      return
    }
    if (feature.key === 'seguridad-verificacion') {
      navigate('/seguridad')
      return
    }
    pushToast({ title: 'Muy pronto', body: `${feature.title} todavía se está preparando.` })
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl p-6">
        <h1 className="text-3xl font-extrabold text-gray-900">Funciones avanzadas</h1>

        <div className="mt-6 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-8 py-10 text-white">
          <p className="text-xs font-bold tracking-widest text-brand-200 uppercase">Más de Latin Love</p>
          <h2 className="mt-3 max-w-lg text-3xl leading-tight font-extrabold">Cupido te acompaña, tú decides</h2>
          <p className="mt-3 max-w-md text-sm text-white/80">
            Recomendaciones explicables, conversaciones auténticas y herramientas para conectar mejor.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {FEATURES.map((feature) => (
            <button
              key={feature.key}
              type="button"
              onClick={() => handleFeatureClick(feature)}
              className="flex items-center gap-4 rounded-2xl bg-white p-5 text-left shadow-sm transition hover:shadow-md"
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white ${feature.iconBg}`}
                aria-hidden
              >
                {feature.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-gray-900">{feature.title}</span>
                <span className="block text-sm text-gray-500">{feature.description}</span>
              </span>
              <span className="shrink-0 text-gray-300" aria-hidden>
                →
              </span>
            </button>
          ))}
        </div>
      </main>
    </AppShell>
  )
}
