import { useEffect, useRef, useState } from 'react'
import { formatDate, localToday } from '../lib/format'

interface Props {
  label: string
  value: string // yyyy-mm-dd or ''
  onChange: (value: string) => void
  min?: string
  max?: string
  placeholder?: string
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`

function parse(value: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(value)
  return match ? { year: Number(match[1]), month: Number(match[2]) - 1 } : null
}

// A date field that opens a calendar popup. Clicking the field (or its calendar icon)
// again closes it. Values are yyyy-mm-dd strings in the browser's local calendar.
export default function DatePicker({ label, value, onChange, min, max, placeholder = 'Any date' }: Props) {
  const [open, setOpen] = useState(false)
  const today = localToday()
  const [view, setView] = useState(() => parse(value) ?? parse(localToday())!)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  function toggle() {
    if (!open) setView(parse(value) ?? parse(today)!)
    setOpen(!open)
  }

  function shift(delta: number) {
    const index = view.year * 12 + view.month + delta
    setView({ year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 })
  }

  const firstWeekday = new Date(view.year, view.month, 1).getDay()
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate()
  const cells: (number | null)[] = [...Array<null>(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]

  return (
    <div className="dropdown datepicker" ref={root} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}>
      <button type="button" className="dropdown-button" aria-label={`${label}: ${value ? formatDate(value) : placeholder}`} aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        <span className={value ? '' : 'muted'}>{value ? formatDate(value) : placeholder}</span>
        <svg className="datepicker-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </button>
      {open && (
        <div className="datepicker-pop" role="dialog" aria-label={`${label} calendar`}>
          <div className="datepicker-head">
            <button type="button" className="datepicker-nav" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
            <strong>{MONTHS[view.month]} {view.year}</strong>
            <button type="button" className="datepicker-nav" aria-label="Next month" onClick={() => shift(1)}>›</button>
          </div>
          <div className="datepicker-grid">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <span key={d} className="datepicker-weekday">{d}</span>)}
            {cells.map((day, i) => {
              if (day === null) return <span key={`blank-${i}`} />
              const date = iso(view.year, view.month, day)
              const disabled = (min !== undefined && date < min) || (max !== undefined && date > max)
              return (
                <button
                  key={date}
                  type="button"
                  disabled={disabled}
                  aria-pressed={date === value}
                  className={`datepicker-day${date === value ? ' selected' : ''}${date === today ? ' today' : ''}`}
                  onClick={() => { onChange(date); setOpen(false) }}
                >
                  {day}
                </button>
              )
            })}
          </div>
          <div className="datepicker-foot">
            <button type="button" onClick={() => { onChange(''); setOpen(false) }}>Clear</button>
            <button type="button" disabled={(min !== undefined && today < min) || (max !== undefined && today > max)} onClick={() => { onChange(today); setOpen(false) }}>Today</button>
          </div>
        </div>
      )}
    </div>
  )
}
