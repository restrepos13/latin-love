import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppShell } from '../components/AppShell'
import { useToastStore } from '../stores/toastStore'

interface AdvancedFeature {
  key: string
  icon: string
  iconBg: string
  titleKey: string
  descriptionKey: string
}

const FEATURES: AdvancedFeature[] = [
  {
    key: 'cupido-ia',
    icon: '💘',
    iconBg: 'bg-rose-600',
    titleKey: 'advancedFeatures.items.cupidoIa.title',
    descriptionKey: 'advancedFeatures.items.cupidoIa.description',
  },
  {
    key: 'afinidad-cupido',
    icon: '✨',
    iconBg: 'bg-amber-500',
    titleKey: 'advancedFeatures.items.afinidadCupido.title',
    descriptionKey: 'advancedFeatures.items.afinidadCupido.description',
  },
  {
    key: 'planear-cita',
    icon: '🌙',
    iconBg: 'bg-blue-600',
    titleKey: 'advancedFeatures.items.planearCita.title',
    descriptionKey: 'advancedFeatures.items.planearCita.description',
  },
  {
    key: 'conecta-sin-filtros',
    icon: '🎭',
    iconBg: 'bg-fuchsia-600',
    titleKey: 'advancedFeatures.items.conectaSinFiltros.title',
    descriptionKey: 'advancedFeatures.items.conectaSinFiltros.description',
  },
  {
    key: 'idiomas-traduccion',
    icon: 'Aa',
    iconBg: 'bg-purple-600',
    titleKey: 'advancedFeatures.items.idiomasTraduccion.title',
    descriptionKey: 'advancedFeatures.items.idiomasTraduccion.description',
  },
  {
    key: 'seguridad-verificacion',
    icon: '🛡️',
    iconBg: 'bg-teal-500',
    titleKey: 'advancedFeatures.items.seguridadVerificacion.title',
    descriptionKey: 'advancedFeatures.items.seguridadVerificacion.description',
  },
  {
    key: 'privacidad-viajes',
    icon: '🔒',
    iconBg: 'bg-yellow-500',
    titleKey: 'advancedFeatures.items.privacidadViajes.title',
    descriptionKey: 'advancedFeatures.items.privacidadViajes.description',
  },
]

export function AdvancedFeaturesPage() {
  const { t } = useTranslation('settingsHub')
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
    pushToast({ title: t('advancedFeatures.comingSoon.title'), body: t('advancedFeatures.comingSoon.body', { feature: t(feature.titleKey) }) })
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl p-6">
        <h1 className="text-3xl font-extrabold text-gray-900">{t('advancedFeatures.title')}</h1>

        <div className="mt-6 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-8 py-10 text-white">
          <p className="text-xs font-bold tracking-widest text-brand-200 uppercase">{t('advancedFeatures.hero.eyebrow')}</p>
          <h2 className="mt-3 max-w-lg text-3xl leading-tight font-extrabold">{t('advancedFeatures.hero.title')}</h2>
          <p className="mt-3 max-w-md text-sm text-white/80">{t('advancedFeatures.hero.description')}</p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {FEATURES.map((feature) => (
            <button
              key={feature.key}
              type="button"
              onClick={() => handleFeatureClick(feature)}
              className="flex items-center gap-4 rounded-2xl bg-white p-5 text-start shadow-sm transition hover:shadow-md"
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white ${feature.iconBg}`}
                aria-hidden
              >
                {feature.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-gray-900">{t(feature.titleKey)}</span>
                <span className="block text-sm text-gray-500">{t(feature.descriptionKey)}</span>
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
