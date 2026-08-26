interface TabBarProps<T extends string> {
  tabs: { key: T; label: string }[]
  activeTab: T
  onChange: (tab: T) => void
  errorTabs?: Set<T>
}

export function TabBar<T extends string>({ tabs, activeTab, onChange, errorTabs }: TabBarProps<T>) {
  return (
    <div role="tablist" className="flex flex-wrap gap-1 border-b border-gray-200">
      {tabs.map((tab) => {
        const isActive = tab.key === activeTab
        const hasError = errorTabs?.has(tab.key)
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.key)}
            className={`relative -mb-px rounded-t-lg px-3 py-2 text-sm font-semibold transition-colors ${
              isActive
                ? 'border border-b-white bg-white text-brand-600'
                : 'border border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
            {hasError && (
              <span
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-red-500"
                aria-label="Esta pestaña tiene un error"
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
