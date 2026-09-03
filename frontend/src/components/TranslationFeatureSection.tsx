import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SiteImage } from './SiteImage'

function CheckBadge() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="10" cy="10" r="10" fill="white" />
      <path
        d="M6 10.5l2.5 2.5L14 7.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-brand-600"
      />
    </svg>
  )
}

function Sparkle({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z" className="fill-amber-400" />
    </svg>
  )
}

interface Bubble {
  side: 'left' | 'right'
  text: string
  time: string
  rtl?: boolean
}

function ChatBubbleRow({ side, text, time, rtl }: Bubble) {
  const avatar = (
    <SiteImage
      src={side === 'left' ? 'avatar-ella.webp' : 'avatar-el.webp'}
      alt=""
      tone={side === 'left' ? 'rose' : 'slate'}
      className="h-11 w-11 shrink-0 rounded-full shadow-md ring-2 ring-white"
    />
  )
  const bubble = (
    <div className="max-w-[220px] rounded-2xl bg-white px-4 py-2.5 shadow-md">
      <p dir={rtl ? 'rtl' : undefined} className="text-sm text-gray-800">
        {text}
      </p>
      <p className="mt-0.5 text-right text-[10px] text-gray-400">{time}</p>
    </div>
  )

  return (
    <div className={`flex items-end gap-3 ${side === 'right' ? 'flex-row-reverse self-end' : 'self-start'}`}>
      {avatar}
      {bubble}
    </div>
  )
}

export function TranslationFeatureSection() {
  const { t } = useTranslation('landing')

  const CONVERSATION: Bubble[] = [
    { side: 'left', text: t('translationFeature.conversation.travel'), time: '10:30' },
    { side: 'right', text: 'ما هي الأماكن التي تود زيارتها يوماً ما؟', time: '10:31', rtl: true },
    { side: 'left', text: t('translationFeature.conversation.food'), time: '12:10' },
    { side: 'right', text: 'ما هو طعامك المفضل؟', time: '12:11', rtl: true },
    { side: 'left', text: t('translationFeature.conversation.keepTalking'), time: '12:22' },
    { side: 'right', text: 'هل تود أن نواصل الحديث؟', time: '12:24', rtl: true },
  ]

  return (
    <section className="bg-brand-100 px-6 py-16 sm:px-8">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-16 lg:grid-cols-2">
        <div>
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl">
            {t('translationFeature.title.line1')}
            <br />
            <span className="text-brand-700">{t('translationFeature.title.line2')}</span>
          </h2>
          <p className="mt-5 max-w-md text-gray-700">{t('translationFeature.subtitle')}</p>

          <ul className="mt-6 space-y-3">
            {[
              t('translationFeature.bullets.instantTranslation'),
              t('translationFeature.bullets.contextAndTone'),
              t('translationFeature.bullets.moreHuman'),
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5 text-sm font-semibold text-gray-800">
                <CheckBadge />
                {item}
              </li>
            ))}
          </ul>

          <Link
            to="/register"
            className="mt-8 inline-block rounded-full bg-gradient-to-r from-brand-900 to-brand-800 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-900/20 transition hover:from-brand-800 hover:to-brand-700"
          >
            {t('translationFeature.cta')}
          </Link>
        </div>

        <div className="relative mx-auto w-full max-w-md py-6">
          <div
            className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-white/70"
            aria-hidden="true"
          />
          <div
            className="absolute left-1/2 top-1/2 h-[22rem] w-[22rem] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-white/50"
            aria-hidden="true"
          />
          <div
            className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center text-4xl text-brand-500"
            aria-hidden="true"
          >
            ♥
          </div>
          <Sparkle className="absolute right-4 top-0 h-9 w-9" />
          <Sparkle className="absolute left-8 top-1/3 h-6 w-6" />
          <Sparkle className="absolute bottom-8 left-4 h-5 w-5" />

          <div className="relative flex flex-col gap-5">
            {CONVERSATION.map((bubble, index) => (
              <ChatBubbleRow key={index} {...bubble} />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
