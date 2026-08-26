import { useState, type KeyboardEvent } from 'react'

interface TagListEditorProps {
  value: string[]
  onChange: (next: string[]) => void
  suggestions?: string[]
  maxTags?: number
  placeholder?: string
}

// Generaliza la mitad de "etiqueta libre" de InterestPicker.tsx (mismas clases
// visuales) para listas de texto simple con sugerencias — InterestPicker en sí
// queda intacto, esto es un componente hermano, no un reemplazo.
export function TagListEditor({
  value,
  onChange,
  suggestions = [],
  maxTags = 10,
  placeholder = 'Escribe y presiona Enter...',
}: TagListEditorProps) {
  const [draft, setDraft] = useState('')

  function addTag(tag: string) {
    const trimmed = tag.trim()
    if (!trimmed || value.length >= maxTags) return
    if (value.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())) {
      setDraft('')
      return
    }
    onChange([...value, trimmed])
    setDraft('')
  }

  function removeTag(tag: string) {
    onChange(value.filter((existing) => existing !== tag))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      addTag(draft)
    }
  }

  const availableSuggestions = suggestions.filter(
    (suggestion) => !value.some((existing) => existing.toLowerCase() === suggestion.toLowerCase())
  )

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((tag) => (
          <span
            key={tag}
            className="flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(tag)}
              className="text-gray-400 hover:text-gray-600"
              aria-label={`Quitar ${tag}`}
            >
              ✕
            </button>
          </span>
        ))}
      </div>

      {value.length < maxTags && (
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      )}

      {availableSuggestions.length > 0 && value.length < maxTags && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {availableSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => addTag(suggestion)}
              className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:border-brand-400 hover:text-brand-600"
            >
              + {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
