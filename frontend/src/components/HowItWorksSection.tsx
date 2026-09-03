import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ProfilePreviewCard } from './ProfilePreviewCard'
import { SwipeActionButtons } from './SwipeActionButtons'

function ChatMockup({ showTranslation = false }: { showTranslation?: boolean }) {
  const { t } = useTranslation('landing')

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
              ✨ {t('howItWorks.chatMockup.aiTranslated')}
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
  const { t } = useTranslation('landing')

  const steps: Step[] = [
    {
      title: t('howItWorks.steps.createProfile.title'),
      description: t('howItWorks.steps.createProfile.description'),
      illustration: (
        <ProfilePreviewCard
          name="Mohamed Ibrahim"
          photo="perfil-mohamed.webp"
          location={t('locations.cairoEgypt')}
          tags={[t('tags.music'), t('tags.photography'), t('tags.art')]}
          bio={t('howItWorks.profiles.mohamed.bio')}
          tone="slate"
          className="relative h-56 w-40"
        />
      ),
    },
    {
      title: t('howItWorks.steps.discoverPeople.title'),
      description: t('howItWorks.steps.discoverPeople.description'),
      illustration: (
        <div className="flex flex-col items-center">
          <div className="relative h-48 w-36">
            <ProfilePreviewCard
              name="Diana To..."
              photo="perfil-diana.webp"
              tone="rose"
              compact
              className="absolute inset-0 -rotate-6"
            />
            <ProfilePreviewCard
              name="Andrea Mendoza"
              photo="perfil-andrea.webp"
              location={t('locations.sanJoseCostaRica')}
              tags={[t('tags.music'), t('tags.photography')]}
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
      title: t('howItWorks.steps.findMatch.title'),
      description: t('howItWorks.steps.findMatch.description'),
      illustration: (
        <div className="flex flex-col items-center">
          <div className="relative h-48 w-36">
            <ProfilePreviewCard
              name="Mohamed"
              photo="perfil-mohamed.webp"
              tone="slate"
              compact
              className="absolute inset-0 -rotate-6"
            />
            <ProfilePreviewCard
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
      title: t('howItWorks.steps.startChat.title'),
      description: t('howItWorks.steps.startChat.description'),
      illustration: <ChatMockup />,
    },
    {
      title: t('howItWorks.steps.noBarriers.title'),
      description: t('howItWorks.steps.noBarriers.description'),
      illustration: <ChatMockup showTranslation />,
    },
  ]

  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:px-8">
      <h2 className="text-3xl font-extrabold tracking-tight text-gray-900 sm:text-4xl">
        {t('howItWorks.title')}
      </h2>
      <p className="mt-3 max-w-lg text-gray-600">
        {t('howItWorks.subtitle.line1')}
        <br />
        {t('howItWorks.subtitle.line2')}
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
