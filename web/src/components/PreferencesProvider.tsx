import { useState, type ReactNode } from 'react'
import { PreferencesContext, type ViewMode } from '../lib/preferencesContext'

const VIEW_MODE_KEY = 'ai-tracker.view-mode'

// Preferences live in this browser only (localStorage), so they follow the person on this
// computer, not their account. Storage can be unavailable (private window), so every read and
// write is guarded and the page works without it.
function loadViewMode(): ViewMode {
  try {
    return window.localStorage.getItem(VIEW_MODE_KEY) === 'grid' ? 'grid' : 'row'
  } catch {
    return 'row'
  }
}

export default function PreferencesProvider({ children }: { children: ReactNode }) {
  const [viewMode, setViewModeState] = useState<ViewMode>(loadViewMode)

  function setViewMode(mode: ViewMode) {
    setViewModeState(mode)
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, mode)
    } catch {
      // not remembered, but it still applies for this visit
    }
  }

  return <PreferencesContext.Provider value={{ viewMode, setViewMode }}>{children}</PreferencesContext.Provider>
}
