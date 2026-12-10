import { usePreferences, type ViewMode } from '../lib/preferencesContext'

const LINK_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </svg>
)

// Small drawings of what each view looks like (not real data).
function RowExample() {
  return (
    <div className="pref-example pref-example-rows" aria-hidden="true">
      {['HW 3', 'HW 5', 'Project 2'].map((name) => (
        <div key={name} className="pref-row">
          <strong>{name}</strong>
          <span>View submission</span>
          <span className="pref-pill">View entry</span>
        </div>
      ))}
    </div>
  )
}

function GridExample() {
  return (
    <div className="pref-example pref-example-grid" aria-hidden="true">
      {['HW 3', 'HW 5', 'HW 7', 'Project 2', 'Final'].map((name) => (
        <div key={name} className="pref-card">
          <div className="pref-card-top">
            <strong>{name}</strong>
            <span className="pref-link">{LINK_ICON}</span>
          </div>
          <span className="pref-line" />
          <span className="pref-line short" />
        </div>
      ))}
    </div>
  )
}

const OPTIONS: { mode: ViewMode; title: string; description: string }[] = [
  { mode: 'row', title: 'Row view', description: 'One entry or action per row, with its buttons on the right.' },
  { mode: 'grid', title: 'Grid view', description: 'Cards, about 4 or 5 to a row, with the submission link as an icon in the top right corner.' },
]

// Settings > Preferences: how a student's or staff member's entries and actions are listed.
export default function PreferencesSettings() {
  const { viewMode, setViewMode } = usePreferences()

  return (
    <div className="preferences">
      <h3>Entry and action layout</h3>
      <p className="muted">Choose how entries and actions are shown for students and staff. This is saved in this browser.</p>
      <div className="pref-options" role="radiogroup" aria-label="Entry and action layout">
        {OPTIONS.map((option) => (
          <label key={option.mode} className={viewMode === option.mode ? 'pref-option selected' : 'pref-option'}>
            <input
              type="radio"
              name="view-mode"
              value={option.mode}
              checked={viewMode === option.mode}
              onChange={() => setViewMode(option.mode)}
            />
            <span className="pref-option-title">{option.title}</span>
            <span className="pref-option-description">{option.description}</span>
            {option.mode === 'row' ? <RowExample /> : <GridExample />}
          </label>
        ))}
      </div>
    </div>
  )
}
