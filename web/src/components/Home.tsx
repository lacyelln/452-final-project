import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import AssignmentStats from './AssignmentStats'
import StudentHistory from './StudentHistory'

type SearchMode = 'students' | 'assignments'

interface StudentResult {
  id: number
  semester_id: number
  full_name: string
  lecture_section: number
  lab_section: number
  net_id: string
  online: boolean
}

const RESULT_LIMIT = 50

// Alphabetical by full name (ignoring case); the same name in several semesters lists the newest first.
function sortStudents(students: StudentResult[]): StudentResult[] {
  return [...students].sort(
    (a, b) => a.full_name.localeCompare(b.full_name, undefined, { sensitivity: 'base' }) || b.semester_id - a.semester_id,
  )
}

function StudentSearchResult({
  student,
  expanded,
  onToggle,
}: {
  student: StudentResult
  expanded: boolean
  onToggle: (id: number) => void
}) {
  const panelId = `student-history-${student.id}`
  return (
    <li className="search-result">
      <div className="student-result-header">
        <strong>{student.full_name}</strong>
        <button
          type="button"
          className="btn btn-secondary btn-small"
          aria-expanded={expanded}
          aria-controls={expanded ? panelId : undefined}
          aria-label={`Stats and history for ${student.full_name}, ${student.net_id}`}
          onClick={() => onToggle(student.id)}
        >
          Stats / history {expanded ? '▴' : '▾'}
        </button>
      </div>
      <span>{student.net_id}</span>
      <span>Lecture {student.lecture_section} · Lab {student.lab_section}</span>
      <span>Semester #{student.semester_id}{student.online ? ' · Online' : ''}</span>
      {expanded && (
        <div id={panelId}>
          <StudentHistory netId={student.net_id} />
        </div>
      )}
    </li>
  )
}

export default function Home() {
  const [openIds, setOpenIds] = useState<Set<number>>(new Set()) // students whose stats/history is expanded
  const [mode, setMode] = useState<SearchMode>('students')
  const [query, setQuery] = useState('')
  const [studentResults, setStudentResults] = useState<StudentResult[]>([])
  const [searchedAssignment, setSearchedAssignment] = useState('')
  const [assignmentSearchVersion, setAssignmentSearchVersion] = useState(0)
  const [hasSearched, setHasSearched] = useState(false)
  const [listing, setListing] = useState<'all' | 'search'>('all') // whether the list is every student or a search
  const [busy, setBusy] = useState(true) // true until the first full list has loaded
  const [error, setError] = useState<string | null>(null)

  // Shows the result of read_students with no filters (every student, alphabetically).
  function showAllStudents(data: unknown, rpcError: { message: string } | null) {
    if (rpcError) {
      setError(rpcError.message)
      setStudentResults([])
      setHasSearched(false)
    } else {
      setStudentResults(sortStudents((data ?? []) as StudentResult[]))
      setListing('all')
      setHasSearched(true)
    }
    setBusy(false)
  }

  // Reload the full list (used when switching back to Students or searching with an empty box).
  async function loadAllStudents() {
    setBusy(true)
    setError(null)
    setSearchedAssignment('')
    const { data, error: rpcError } = await supabase.rpc('read_students')
    showAllStudents(data, rpcError)
  }

  // Show all students as soon as the page opens.
  useEffect(() => {
    let cancelled = false
    supabase.rpc('read_students').then(({ data, error: rpcError }) => {
      if (!cancelled) showAllStudents(data, rpcError)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function toggleHistory(id: number) {
    setOpenIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function changeMode(nextMode: SearchMode) {
    setMode(nextMode)
    setStudentResults([])
    setSearchedAssignment('')
    setHasSearched(false)
    setError(null)
    setQuery('')
    if (nextMode === 'students') loadAllStudents()
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const searchTerm = query.trim()
    if (!searchTerm && mode === 'students') {
      await loadAllStudents()
      return
    }
    if (!searchTerm) {
      setError('Enter an assignment to search.')
      setHasSearched(false)
      setStudentResults([])
      setSearchedAssignment('')
      return
    }

    setBusy(true)
    setError(null)
    setHasSearched(false)
    setStudentResults([])
    setSearchedAssignment('')

    try {
      if (mode === 'students') {
        const [nameSearch, netIdSearch] = await Promise.all([
          supabase.rpc('read_students', { p_full_name: searchTerm }).limit(RESULT_LIMIT),
          supabase.rpc('read_students', { p_net_id: searchTerm }).limit(RESULT_LIMIT),
        ])

        if (nameSearch.error) throw new Error(nameSearch.error.message)
        if (netIdSearch.error) throw new Error(netIdSearch.error.message)

        const students = new Map<number, StudentResult>()
        for (const student of [...(nameSearch.data ?? []), ...(netIdSearch.data ?? [])]) {
          students.set(student.id, student)
        }
        setStudentResults(sortStudents([...students.values()]))
        setListing('search')
      } else {
        setSearchedAssignment(searchTerm)
        setAssignmentSearchVersion((version) => version + 1)
      }

      setHasSearched(true)
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Search failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const resultCount = studentResults.length

  return (
    <div className="home">
      <header className="home-intro">
        <h2>Find a student or assignment</h2>
        <p className="muted">Search registered students or assignments in recorded AI-use entries.</p>
      </header>

      <form className="home-search" onSubmit={search}>
        <div className="search-modes" role="group" aria-label="Choose what to search">
          <button
            type="button"
            className={mode === 'students' ? 'search-mode active' : 'search-mode'}
            aria-pressed={mode === 'students'}
            disabled={busy}
            onClick={() => changeMode('students')}
          >
            Students
          </button>
          <button
            type="button"
            className={mode === 'assignments' ? 'search-mode active' : 'search-mode'}
            aria-pressed={mode === 'assignments'}
            disabled={busy}
            onClick={() => changeMode('assignments')}
          >
            Assignments
          </button>
        </div>
        <label className="visually-hidden" htmlFor="home-search-input">
          {mode === 'students' ? 'Search by student name or Net ID' : 'Search assignment names'}
        </label>
        <input
          id="home-search-input"
          className="home-search-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={mode === 'students' ? 'Student name or Net ID' : 'Assignment name'}
          maxLength={100}
          disabled={busy}
          required={mode === 'assignments'}
        />
        <button className="btn home-search-button" type="submit" disabled={busy}>
          {busy ? 'Searching...' : 'Search'}
        </button>
      </form>

      {error && <p className="error search-message" role="alert">{error}</p>}

      {mode === 'assignments' && searchedAssignment && (
        <AssignmentStats key={assignmentSearchVersion} searchTerm={searchedAssignment} />
      )}

      {mode === 'students' && hasSearched && (
        <section className="search-results" aria-live="polite">
          <h3>
            {resultCount === 0
              ? 'No results found'
              : listing === 'all'
                ? `All students (${resultCount})`
                : resultCount === RESULT_LIMIT
                  ? `Showing up to ${RESULT_LIMIT} results`
                  : `${resultCount} result${resultCount === 1 ? '' : 's'}`}
          </h3>

          {mode === 'students' && studentResults.length > 0 && (
            <ul className="result-list">
              {studentResults.map((student) => (
                <StudentSearchResult
                  key={student.id}
                  student={student}
                  expanded={openIds.has(student.id)}
                  onToggle={toggleHistory}
                />
              ))}
            </ul>
          )}

        </section>
      )}
    </div>
  )
}
