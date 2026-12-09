import { useEffect, useRef, useState } from 'react'

interface Props {
  label: string // accessible name and field label
  options: { value: number; label: string }[]
  selected: number[] | null // null = everything (all boxes checked)
  onChange: (selected: number[] | null) => void
  allLabel?: string // button text when nothing is picked
}

// A dropdown whose rows are checkboxes. Nothing checked means "all".
export default function CheckboxDropdown({ label, options, selected, onChange, allLabel = 'All' }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const picked = selected === null ? options : options.filter((option) => selected.includes(option.value))
  const allPicked = selected === null || (options.length > 0 && picked.length === options.length)
  const summary = allPicked ? allLabel : picked.length === 0 ? 'None' : picked.length <= 2 ? picked.map((o) => o.label).join(', ') : `${picked.length} selected`

  return (
    <div className="dropdown" ref={root} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}>
      <button
        type="button"
        className="dropdown-button"
        aria-label={`${label}: ${summary}`}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{summary}</span>
        <span className="dropdown-chevron" aria-hidden>▾</span>
      </button>
      {open && (
        <div className="dropdown-list" role="group" aria-label={label}>
          {options.length === 0 && <p className="muted dropdown-empty">None</p>}
          {options.length > 0 && (
            <button type="button" className="dropdown-clear dropdown-select-all" onClick={() => onChange(allPicked ? [] : null)}>
              {allPicked ? 'Deselect all' : 'Select all'}
            </button>
          )}
          {options.map((option) => (
            <label key={option.value} className="dropdown-item dropdown-check">
              <input
                type="checkbox"
                checked={selected === null || selected.includes(option.value)}
                onChange={(e) => {
                  const current = selected ?? options.map((o) => o.value)
                  const next = e.target.checked ? [...current, option.value] : current.filter((v) => v !== option.value)
                  onChange(next.length === options.length ? null : next)
                }}
              />
              {option.label}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
