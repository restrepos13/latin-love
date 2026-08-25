import { useEffect, useState, type KeyboardEvent } from 'react'
import { api } from '../lib/api'
import type { Interest } from '../types'

const MAX_CUSTOM_TAGS = 10

interface InterestPickerProps {
  interestIds: string[]
  customTags: string[]
  onChange: (interestIds: string[], customTags: string[]) => void
}

export function InterestPicker({ interestIds, customTags, onChange }: InterestPickerProps) {
  const [catalog, setCatalog] = useState<Interest[]>([])
  const [draft, setDraft] = useState('')

  useEffect(() => {
    api.get<Interest[]>('/interests').then((res) => setCatalog(res.data))
  }, [])

  function toggleInterest(id: string) {
    const next = interestIds.includes(id)
      ? interestIds.filter((existing) => existing !== id)
      : [...interestIds, id]
    onChange(next, customTags)
  }

  function addCustomTag() {
    const tag = draft.trim()
    if (!tag || customTags.length >= MAX_CUSTOM_TAGS) return
    if (customTags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
      setDraft('')
      return
    }
    onChange(interestIds, [...customTags, tag])
    setDraft('')
  }

  function removeCustomTag(tag: string) {
    onChange(interestIds, customTags.filter((existing) => existing !== tag))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      addCustomTag()
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {catalog.map((interest) => {
          const selected = interestIds.includes(interest.id)
          return (
            <button
              key={interest.id}
              type="button"
              onClick={() => toggleInterest(interest.id)}
              className={`rounded-full border px-3 py-1 text-sm ${
                selected
                  ? 'border-brand-500 bg-brand-500 text-white'
                  : 'border-gray-300 text-gray-600 hover:border-brand-400'
              }`}
            >
              {interest.label}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {customTags.map((tag) => (
          <span
            key={tag}
            className="flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeCustomTag(tag)}
              className="text-gray-400 hover:text-gray-600"
              aria-label={`Quitar ${tag}`}
            >
              ✕
            </button>
          </span>
        ))}
      </div>

      {customTags.length < MAX_CUSTOM_TAGS && (
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Escribe un gusto y presiona Enter..."
          className="mt-3 w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      )}
    </div>
  )
}
