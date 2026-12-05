import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

interface Student {
  id: number
  full_name: string
  net_id: string
  semester_id: number
  lecture_section: number
  lab_section: number | null
}

interface Entry {
  id: number
  assignment: string
  date: string
}

interface Props {
  needsEntry: boolean
  onSelect: (studentId: string, entryId: string) => void
  semesterId?: number | null
  disabled?: boolean
}

const STUDENT_LIMIT = 50
const ENTRY_LIMIT = 100

export default function EntryPicker({ needsEntry, onSelect, semesterId, disabled = false }: Props) {
  const [name, setName] = useState('')
  const [students, setStudents] = useState<Student[]>([])
  const [studentId, setStudentId] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const [entryId, setEntryId] = useState('')
  const [searched, setSearched] = useState(false)
  const [moreStudents, setMoreStudents] = useState(false)
  const [moreEntries, setMoreEntries] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latestSearch = useRef(0)

  function resetResults() {
    latestSearch.current++ // ignore any search still in flight
    setBusy(false)
    setStudents([])
    setStudentId('')
    setEntries([])
    setEntryId('')
    setSearched(false)
    setMoreStudents(false)
    setMoreEntries(false)
    setError(null)
    onSelect('', '')
  }

  // Search as the user types (a short pause after the last keystroke).
  useEffect(() => {
    const term = name.trim()
    if (!term) return
    const timer = setTimeout(() => void searchStudents(term), 250)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, semesterId])

  async function searchStudents(searchName: string) {
    if (!searchName) {
      setError('Enter a student name to search.')
      return
    }

    const requestId = ++latestSearch.current
    setBusy(true)
    setError(null)
    setSearched(false)
    setMoreStudents(false)
    setMoreEntries(false)

    const { data, error: searchError } = await supabase
      .rpc('read_students', {
        p_full_name: searchName,
        ...(semesterId != null ? { p_semester_id: semesterId } : {}),
      })
      .limit(STUDENT_LIMIT + 1)

    if (requestId !== latestSearch.current) return // a newer search replaced this one
    setBusy(false)
    if (searchError) {
      setError(`Could not search students: ${searchError.message}`)
      return
    }
    setStudents((data ?? []).slice(0, STUDENT_LIMIT))
    setMoreStudents((data ?? []).length > STUDENT_LIMIT)
    setSearched(true)
  }

  async function selectStudent(id: string) {
    setStudentId(id)
    setEntryId('')
    setEntries([])
    setMoreEntries(false)
    setError(null)
    onSelect(id, '')

    if (!id || !needsEntry) return

    setBusy(true)
    // Already newest first; keep the latest ENTRY_LIMIT and note if there were more.
    const { data, error: entriesError } = await supabase.rpc('read_entries', { p_student_id: Number(id) })

    setBusy(false)
    if (entriesError) {
      setError(`Could not load entries: ${entriesError.message}`)
      return
    }
    setEntries((data ?? []).slice(0, ENTRY_LIMIT))
    setMoreEntries((data ?? []).length > ENTRY_LIMIT)
  }

  return (
    <div className="entry-picker">
      <form className="entry-student-search" onSubmit={(event) => { event.preventDefault(); void searchStudents(name.trim()) }}>
        <div className="student-search-field">
          <label className="field">
            <span>Student name</span>
            <input
              type="search"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                resetResults()
              }}
              placeholder="Search by name"
              autoComplete="off"
              disabled={disabled}
            />
          </label>
          {students.length > 0 && studentId === '' && (
            <ul className="student-suggestions" aria-label="Matching students">
              {students.map((student) => (
                <li key={student.id}>
                  <button type="button" onClick={() => void selectStudent(String(student.id))}>
                    <strong>{student.full_name}</strong> ({student.net_id}) — Semester #{student.semester_id}, lecture {student.lecture_section}{student.lab_section === null ? '' : `, lab ${student.lab_section}`}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button className="btn" type="submit" disabled={busy || disabled}>
          {busy ? 'Loading...' : 'Find student'}
        </button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}
      {searched && students.length === 0 && <p className="muted">No students found.</p>}
      {moreStudents && <p className="muted">Only the first {STUDENT_LIMIT} students are shown. Search a more specific name.</p>}
      {studentId !== '' && (
        <p className="muted">Selected: {students.find((student) => String(student.id) === studentId)?.full_name}</p>
      )}

      {needsEntry && studentId && !busy && !error && (
        <>
          {entries.length === 0 ? (
            <p className="muted">This student has no AI-use entries.</p>
          ) : (
            <label className="field">
              <span>Choose AI-use entry</span>
              <select
                value={entryId}
                disabled={disabled}
                onChange={(event) => {
                  setEntryId(event.target.value)
                  onSelect(studentId, event.target.value)
                }}
              >
                <option value="">Choose an entry...</option>
                {entries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.assignment} — {entry.date} (entry #{entry.id})
                  </option>
                ))}
              </select>
            </label>
          )}
          {moreEntries && <p className="muted">Only the latest {ENTRY_LIMIT} entries are shown.</p>}
        </>
      )}
    </div>
  )
}
