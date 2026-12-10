import { createContext, useContext } from 'react'

// "row": entries and actions listed one per row. "grid": a grid of cards, about 4-5 per row.
export type ViewMode = 'row' | 'grid'

export interface Preferences {
  viewMode: ViewMode
  setViewMode: (mode: ViewMode) => void
}

export const PreferencesContext = createContext<Preferences | null>(null)

export function usePreferences(): Preferences {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used inside <PreferencesProvider>')
  return ctx
}
