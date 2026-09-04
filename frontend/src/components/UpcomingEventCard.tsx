import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '../i18n'
import { api } from '../lib/api'
import type { EventSummary } from '../types'

function formatEventWhen(startsAtIso: string): string {
  const date = new Date(startsAtIso)
  const locale = i18n.language || 'es'
  const weekday = date.toLocaleDateString(locale, { weekday: 'long' })
  const time = date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} · ${time}`
}

export function UpcomingEventCard() {
  const { t } = useTranslation('settingsHub')
  const [event, setEvent] = useState<EventSummary | null | undefined>(undefined)

  useEffect(() => {
    api
      .get<EventSummary | null>('/events/next')
      .then((res) => setEvent(res.data))
      .catch(() => setEvent(null))
  }, [])

  if (!event) return null

  return (
    <div className="overflow-hidden rounded-2xl bg-brand-50">
      {event.imageUrl && (
        <img src={event.imageUrl} alt="" loading="lazy" decoding="async" className="h-32 w-full object-cover" />
      )}
      <div className="p-5">
        <p className="text-xs font-bold tracking-wide text-brand-600 uppercase">{t('upcomingEvent.eyebrow')}</p>
        <p className="mt-2 text-sm font-semibold text-gray-500">{formatEventWhen(event.startsAt)}</p>
        <h3 className="mt-1 text-xl leading-snug font-bold text-gray-900">{event.title}</h3>
        {event.location && <p className="mt-2 text-sm text-gray-600">📍 {event.location}</p>}
      </div>
    </div>
  )
}
