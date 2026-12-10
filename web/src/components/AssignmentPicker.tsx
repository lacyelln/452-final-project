import { useId, useState, type KeyboardEvent } from 'react'
import { assignmentKey } from '../lib/assignment'
import type { Assignment } from '../lib/assignments'

// A dropdown of the imported assignments that you can also type into to narrow the list, like the
// student search. The value is always a real assignment (its id), never free text: typing only
// filters, and the choice isn't made until a row is picked.
export default function AssignmentPicker({ assignments, valueId, onChange, disabled = false }: {
  assignments: Assignment[]
  valueId: number | null
  onChange: (id: number | null) => void
  disabled?: boolean
}) {
  const [typed, setTyped] = useState('') // what has been typed since the last pick
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()

  const chosen = assignments.find((assignment) => assignment.id === valueId) ?? null
  const text = chosen ? chosen.name : typed
  const term = typed.trim().toLowerCase()
  const matches = chosen || !term
    ? assignments
    : assignments.filter((a) => a.name.toLowerCase().includes(term) || assignmentKey(a.name).includes(assignmentKey(term)))

  function pick(assignment: Assignment) {
    onChange(assignment.id)
    setTyped('')
    setOpen(false)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((index) => Math.min(index + 1, matches.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter' && open && matches[active]) {
      event.preventDefault() // don't submit the form; just choose the highlighted assignment
      pick(matches[active])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="dropdown assignment-picker" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
      <input
        type="text"
        role="combobox"
        aria-label="Assignment"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={assignments.length === 0 ? 'No assignments imported yet' : 'Choose or type to search...'}
        value={text}
        disabled={disabled || assignments.length === 0}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onChange={(event) => {
          if (chosen) onChange(null) // editing a chosen name starts a new search
          setTyped(event.target.value)
          setActive(0)
          setOpen(true)
        }}
      />
      {open && (
        <ul className="dropdown-list" role="listbox" id={listId}>
          {matches.length === 0 && <li className="dropdown-item muted" role="presentation">No assignment matches “{typed.trim()}”</li>}
          {matches.map((assignment, index) => (
            <li
              key={assignment.id}
              role="option"
              aria-selected={assignment.id === valueId}
              className={`dropdown-item${index === active ? ' active' : ''}${assignment.id === valueId ? ' selected' : ''}`}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => event.preventDefault()} // keep focus in the input
              onClick={() => pick(assignment)}
            >
              {assignment.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
