import { useEffect, useState } from 'react'
import { readAll } from '../lib/readAll'
import { normalizeHomework } from '../lib/assignment'
import { groupNotes } from '../lib/groupNotes'
import type { Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import { externalUrl, formatDate } from '../lib/format'
import type { EntryRecord } from '../lib/editHistory'
import AuthorLine from './AuthorLine'
import EditHistory from './EditHistory'

type EntryRow = EntryRecord

interface Student {
  id: number
  full_name: string
  net_id: string
  semester_id: number
}

interface Loaded {
  key: string // which search + semester this answers
  entries: EntryRow[]
  students: Map<number, Student>
  staffNames: Map<number, string>
  error: string | null
}

// Entries for the selected assignment (just the chosen semester when semesterId isn't
// null), plus the students and staff needed to name them. Every query is an rpc: read_entries,
// read_students (by id list) and read_staff.
async function loadEntries(term: string, semesterId: number | null): Promise<Omit<Loaded, 'key'>> {
  try {
    const matches = await readAll<EntryRow>((from, to) =>
      supabase
        .rpc('read_entries', { p_assignment: term, ...(semesterId === null ? {} : { p_semester_id: semesterId }) })
        .range(from, to),
    )
    const entries = matches.filter((entry) => normalizeHomework(entry.assignment) === term)
    if (entries.length === 0) return { entries, students: new Map(), staffNames: new Map(), error: null }

    const studentIds = [...new Set(entries.map((entry) => entry.student_id))]
    const [studentRows, staffResult] = await Promise.all([
      readAll<Student>((from, to) => supabase.rpc('read_students', { p_ids: studentIds }).range(from, to)),
      supabase.rpc('read_staff'), // everyone, including deactivated staff who wrote older entries
    ])
    if (staffResult.error) throw new Error(staffResult.error.message)

    const staffNames = new Map(
      ((staffResult.data ?? []) as { id: number; first_name: string; last_name: string }[]).map((staff) => [
        staff.id,
        `${staff.first_name} ${staff.last_name}`,
      ]),
    )
    return { entries, students: new Map(studentRows.map((student) => [student.id, student])), staffNames, error: null }
  } catch (error) {
    return {
      entries: [],
      students: new Map(),
      staffNames: new Map(),
      error: error instanceof Error ? error.message : 'Unable to load entries.',
    }
  }
}

// The assignment result: a plain list of its entries, each showing its student
// and who wrote it. Newest first (the order read_entries returns).
export default function AssignmentEntries({
  searchTerm,
  semesterId,
  semesters,
  entryNotes = false,
  allowedIds,
}: {
  searchTerm: string
  semesterId: number | null // the page's semester setting (null = All semesters)
  semesters: Semester[]
  allowedIds?: Set<number> // only show entries with these ids (the Stats filters)
  entryNotes?: boolean // also show each entry's own note on its row (or an italic "No notes")
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [notesFor, setNotesFor] = useState<string | null>(null)
  const [historyOf, setHistoryOf] = useState<EntryRow | null>(null) // the entry whose edit history is open
  const key = `${searchTerm}|${semesterId ?? 'all'}`
  const showNotes = notesFor === key

  useEffect(() => {
    let cancelled = false
    loadEntries(searchTerm, semesterId).then((result) => {
      if (!cancelled) setLoaded({ key, ...result })
    })
    return () => {
      cancelled = true
    }
  }, [searchTerm, semesterId, key])

  if (loaded === null || loaded.key !== key) return <p className="muted" role="status">Loading entries...</p>
  if (loaded.error) return <p className="error" role="alert">Could not load entries: {loaded.error}</p>

  const semesterNames = new Map(semesters.map((semester) => [semester.id, semester.name]))
  const entries = allowedIds ? loaded.entries.filter((entry) => allowedIds.has(entry.id)) : loaded.entries
  const notes = showNotes ? groupNotes(entries) : []

  return (
    <section className="search-results" aria-live="polite">
      <h3>AI entries for {searchTerm || '(Untitled assignment)'} ({entries.length})</h3>
      {entries.length === 0 ? (
        <p className="muted">No entries to display</p>
      ) : (
        <>
          <div className="assignment-notes">
            <button type="button" className="btn btn-secondary btn-small" aria-expanded={showNotes} aria-controls={showNotes ? 'assignment-notes-summary' : undefined} onClick={() => setNotesFor(showNotes ? null : key)}>
              {showNotes ? 'Hide all notes' : 'View all notes'}
            </button>
            {showNotes && (
              <div id="assignment-notes-summary" className="assignment-notes-summary" role="region" aria-label="Distinct assignment notes" tabIndex={0}>
                {notes.length === 0 ? <p className="muted">No notes provided.</p> : (
                  <ul>
                    {notes.map(({ note, count }) => (
                      <li key={note}>
                        <span className="assignment-note-text">{note}</span>
                        <strong aria-label={`${count} ${count === 1 ? 'entry' : 'entries'}`}>x{count}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
          <ul className="result-list">
            {entries.map((entry) => {
              const student = loaded.students.get(entry.student_id)
              const url = externalUrl(entry.submission_link)
              const semester =
                semesterId === null && student
                  ? (semesterNames.get(student.semester_id) ?? `Semester #${student.semester_id}`)
                  : undefined
              return (
                <li key={entry.id} className="search-result">
                  <div className="student-result-info">
                    <strong>{student?.full_name ?? 'Unknown student'}</strong>
                    <span className="student-netid">(netId: {student?.net_id ?? '?'})</span>
                    <span>{formatDate(entry.date)}</span>
                    {semester && <span>{semester}</span>}
                    <AuthorLine
                      writtenBy={loaded.staffNames.get(entry.entered_by) ?? 'Unknown staff'}
                      updatedBy={entry.updated_by === null ? null : (loaded.staffNames.get(entry.updated_by) ?? 'Unknown staff')}
                      updatedAt={entry.updated_at}
                    />
                    {entry.updated_at && (
                      <button type="button" className="history-link" onClick={() => setHistoryOf(entry)}>View history</button>
                    )}
                    {url && (
                      <span>
                        <a href={url} target="_blank" rel="noopener noreferrer">View submission</a>
                      </span>
                    )}
                  </div>
                  {entryNotes && (
                    <p className={entry.notes?.trim() ? 'entry-notes' : 'entry-notes none'}>
                      {entry.notes?.trim() || 'No notes'}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {historyOf && <EditHistory kind="entry" record={historyOf} staffNames={loaded.staffNames} onClose={() => setHistoryOf(null)} />}
    </section>
  )
}
