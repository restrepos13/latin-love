import { useState } from 'react'
import type { CategoryDetailItem } from '../../types'

interface CategoryDetailListEditorProps {
  value: CategoryDetailItem[]
  onChange: (next: CategoryDetailItem[]) => void
  categorySuggestions?: string[]
  maxItems?: number
}

export function CategoryDetailListEditor({
  value,
  onChange,
  categorySuggestions = [],
  maxItems = 10,
}: CategoryDetailListEditorProps) {
  const [category, setCategory] = useState('')
  const [detail, setDetail] = useState('')

  function addItem() {
    const trimmedCategory = category.trim()
    const trimmedDetail = detail.trim()
    if (!trimmedCategory || !trimmedDetail || value.length >= maxItems) return
    onChange([...value, { category: trimmedCategory, detail: trimmedDetail }])
    setCategory('')
    setDetail('')
  }

  function removeItem(index: number) {
    onChange(value.filter((_, i) => i !== index))
  }

  return (
    <div>
      <div className="flex flex-col gap-2">
        {value.map((item, index) => (
          <div
            key={`${item.category}-${index}`}
            className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm"
          >
            <span>
              <span className="font-semibold text-gray-800">{item.category}:</span>{' '}
              <span className="text-gray-600">{item.detail}</span>
            </span>
            <button
              type="button"
              onClick={() => removeItem(index)}
              className="shrink-0 text-gray-400 hover:text-gray-600"
              aria-label={`Quitar ${item.category}`}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {value.length < maxItems && (
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Categoría (ej: Música)"
            list="category-suggestions"
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <input
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            placeholder="Detalle (ej: Reggaetón, salsa)"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addItem()
              }
            }}
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={addItem}
            className="shrink-0 rounded-lg bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200"
          >
            Agregar
          </button>
        </div>
      )}

      {categorySuggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {categorySuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setCategory(suggestion)}
              className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:border-brand-400 hover:text-brand-600"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
      <datalist id="category-suggestions">
        {categorySuggestions.map((suggestion) => (
          <option key={suggestion} value={suggestion} />
        ))}
      </datalist>
    </div>
  )
}
