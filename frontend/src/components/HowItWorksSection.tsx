import type { ReactNode } from 'react'
import { SiteImage } from './SiteImage'
import { SwipeActionButtons } from './SwipeActionButtons'

type Tone = 'brand' | 'rose' | 'slate'

function SwipeCard({
  name,
  location,
  tags,
  bio,
  tone,
  photo,
  compact = false,
  className = '',
}: {
  name: string
  location?: string
  tags?: string[]
  bio?: string
  tone: Tone
  photo: string
  compact?: boolean
  className?: string
}) {
  // Sin `relative` en la base a propósito: los pasos 2 y 3 pasan
  // `absolute inset-0`, y al chocar las dos utilidades de posición ganaba
  // `relative` por el orden del CSS generado, no por el del atributo. La
  // tarjeta dejaba de llenar su contenedor y colapsaba a 8px de alto — dos de
  // los cinco pasos se veían vacíos. Cada llamador declara su posición; la
  // franja del nombre funciona igual, porque `absolute` también crea bloque
  // contenedor.
  return (
    <div className={`overflow-hidden rounded-2xl shadow-xl ${className}`}>
      {/* La franja con el nombre tapa el tercio inferior, así que el encuadre
          se ancla arriba para que la cara no quede cubierta. */}
      <SiteImage
        src={photo}
        alt=""
        tone={tone}
        className="absolute inset-0 h-full w-full"
        objectPosition="center 30%"
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3">
        <p className={`font-bold text-white ${compact ? 'text-xs' : 'text-sm'}`}>{name}</p>
        {location && <p className="text-[11px] text-white/80">📍 {location}</p>}
        {tags && (
          <div className="mt-1 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
        {bio && <p className="mt-2 line-clamp-3 text-[11px] leading-snug text-white/90">{bio}</p>}
      </div>
    </div>
  )
}

function ChatMockup({ showTranslation = false }: { showTranslation?: boolean }) {
  return (
    <div className="flex h-56 w-44 flex-col overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-black/5">
      <div className="border-b border-gray-100 px-3 py-2">
        <p className="text-[10px] font-bold uppercase tracking-wide text-gray-700">
          You matched with San
        </p>
        <p className="text-[9px] text-gray-400">on 2/9/26</p>
      </div>
      <div className="flex-1 space-y-1.5 overflow-hidden px-2.5 py-2">
        <p className="text-center text-[8px] text-gray-400">Today, 8:40 AM</p>
        <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-tr-sm bg-brand-500 px-2 py-1 text-[9px] text-white">
          Hi! Nice to meet you!
        </p>
        <p className="text-center text-[8px] text-gray-400">Today, 5:32 PM</p>
        <p className="w-fit max-w-[80%] rounded-2xl rounded-tl-sm bg-gray-100 px-2 py-1 text-[9px] text-gray-700">
          hai hai
        </p>
        <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-tr-sm bg-brand-500 px-2 py-1 text-[9px] text-white">
          How's your day going?
        </p>
        <div>
          <p className="w-fit max-w-[80%] rounded-2xl rounded-tl-sm bg-gray-100 px-2 py-1 text-[9px] text-gray-700">
            lonely without u
          </p>
          {showTranslation && (
            <p className="mt-0.5 flex items-center gap-1 text-[8px] font-medium text-brand-600">
              ✨ Traducido IA
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5 border-t border-gray-100 px-2 py-1.5">
        <div className="h-5 w-5 shrink-0 rounded-full bg-gray-200" />
        <div className="flex-1 rounded-full bg-gray-100 px-2 py-1 text-[8px] text-gray-400">
          Type a message
        </div>
        <span className="text-[8px] font-semibold text-gray-400">GIF</span>
      </div>
    </div>
  )
}

function StepConnector() {
  return (
    <svg
      viewBox="0 0 60 24"
      className="hidden h-6 w-14 shrink-0 text-brand-300 lg:block"
      aria-hidden="true"
    >
      <path
        d="M2 4c14 0 14 16 28 16s14-16 28-16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="4 4"
        strokeLinecap="round"
      />
      <polygon points="52,18 60,20 54,24" fill="currentColor" />
    </svg>
  )
}

interface Step {
  title: string
  description: string
  illustration: ReactNode
}

export function HowItWorksSection() {
  const steps: Step[] = [
    {
      title: '1. Crea tu perfil',
      description: 'Cuéntanos quién eres, qué te gusta y qué estás buscando.',
      illustration: (
        <SwipeCard
          name="Mohamed Ibrahim"
          photo="perfil-mohamed.webp"
          location="El Cairo, Egipto"
          tags={['Música', 'Fotografía', 'Arte']}
          bio="Hola, tengo 28 años y trabajo como piloto en una aerolínea. Me gustaría conocer a chicas latinas ya que viajo a latinoamérica siempre…"
          tone="slate"
          className="relative h-56 w-40"
        />
      ),
    },
    {
      title: '2. Descubre personas',
      description: 'Explora perfiles de Latinoamérica que comparten tus intereses.',
      illustration: (
        <div className="flex flex-col items-center">
          <div className="relative h-48 w-36">
            <SwipeCard
              name="Diana To..."
              photo="perfil-diana.webp"
              tone="rose"
              compact
              className="absolute inset-0 -rotate-6"
            />
            <SwipeCard
              name="Andrea Mendoza"
              photo="perfil-andrea.webp"
              location="San José, Costa Rica"
              tags={['Música', 'Fotografía']}
              tone="brand"
              compact
              className="absolute inset-0 rotate-3"
            />
          </div>
          <SwipeActionButtons size="sm" className="mt-4" />
        </div>
      ),
    },
    {
      title: '3. Encuentra el match',
      description: 'Nuestro sistema identifica afinidades para mostrarte conexiones ideales.',
      illustration: (
        <div className="flex flex-col items-center">
          <div className="relative h-48 w-36">
            <SwipeCard
              name="Mohamed"
              photo="perfil-mohamed.webp"
              tone="slate"
              compact
              className="absolute inset-0 -rotate-6"
            />
            <SwipeCard
              name="Andrea Mendoza"
              photo="perfil-andrea.webp"
              tone="brand"
              compact
              className="absolute inset-0 rotate-6"
            />
            {/* Corazón grande del diseño, no un círculo con un carácter ♥
                dentro: como forma sólida se lee a este tamaño y no depende de
                cómo cada sistema dibuje ese glifo tipográfico. */}
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_6px_16px_rgba(190,18,60,0.45)]"
            >
              <path
                d="M12 21s-8.5-5.6-8.5-11.2C3.5 6.4 6.1 4 9.1 4c1.9 0 2.9 1.6 2.9 1.6S13 4 14.9 4c3 0 5.6 2.4 5.6 5.8C20.5 15.4 12 21 12 21Z"
                fill="#c81e5a"
              />
            </svg>
          </div>
          <SwipeActionButtons size="sm" className="mt-4" />
        </div>
      ),
    },
    {
      title: '4. Empieza a conversar',
      description: 'Haz match, abre el chat y comienza a conocer a esa persona especial.',
      illustration: <ChatMockup />,
    },
    {
      title: '5. Habla sin barreras',
      description:
        'Nuestra IA traduce tus mensajes en tiempo real para que se entiendan sin importar el idioma.',
      illustration: <ChatMockup showTranslation />,
    },
  ]

  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:px-8">
      <h2 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
        ¿Cómo funciona?
      </h2>
      <p className="mt-3 max-w-lg text-gray-600">
        Conectar es más fácil cuando tienes algo en común.
        <br />
        Así es como Latin-love te ayuda a encontrar conexiones reales.
      </p>

      <div className="mt-14 flex flex-col items-start gap-12 lg:flex-row lg:items-center lg:gap-0">
        {steps.map((step, index) => (
          <div key={step.title} className="flex items-center lg:contents">
            <div className="flex w-full flex-col items-center text-center lg:w-48">
              <div className="flex h-56 items-center justify-center">{step.illustration}</div>
              <p className="mt-4 text-sm font-bold text-gray-900">{step.title}</p>
              <p className="mt-1 text-xs text-gray-500">{step.description}</p>
            </div>
            {index < steps.length - 1 && <StepConnector />}
          </div>
        ))}
      </div>
    </section>
  )
}
