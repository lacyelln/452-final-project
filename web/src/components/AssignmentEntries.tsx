import { useEffect, useState } from 'react'
import type { Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import EntryCard from './EntryCard'

interface EntryRow {
  id: number
  student_id: number
  assignment: string
  date: string
  notes: string | null
  submission_link: string
  entered_by: number
}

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

const PAGE_SIZE = 500

// Reads every row of a set-returning rpc by requesting it a page at a time (the API caps one
// response at its row limit). The rpc must have a fully deterministic order for this to be exact.
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const rowsOnPage = (data ?? []) as T[]
    rows.push(...rowsOnPage)
    if (rowsOnPage.length < PAGE_SIZE) return rows
  }
}

// Entries whose assignment matches the search (just the chosen semester when semesterId isn't
// null), plus the students and staff needed to name them. Every query is an rpc: read_entries,
// read_students (by id list) and read_staff.
async function loadEntries(term: string, semesterId: number | null): Promise<Omit<Loaded, 'key'>> {
  try {
    const entries = await readAll<EntryRow>((from, to) =>
      supabase
        .rpc('read_entries', { p_assignment: term, ...(semesterId === null ? {} : { p_semester_id: semesterId }) })
        .range(from, to),
    )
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

// The assignment search result: a plain list of the matching entries, each showing its student
// and who wrote it. Newest first (the order read_entries returns).
export default function AssignmentEntries({
  searchTerm,
  semesterId,
  semesters,
}: {
  searchTerm: string
  semesterId: number | null // the page's semester setting (null = All semesters)
  semesters: Semester[]
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const key = `${searchTerm}|${semesterId ?? 'all'}`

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

  return (
    <section className="search-results" aria-live="polite">
      <h3>Entries matching “{searchTerm}” ({loaded.entries.length})</h3>
      {loaded.entries.length === 0 ? (
        <p className="muted">No entries to display</p>
      ) : (
        <ul className="history-list">
          {loaded.entries.map((entry) => {
            const student = loaded.students.get(entry.student_id)
            return (
              <EntryCard
                key={entry.id}
                assignment={entry.assignment}
                date={entry.date}
                semester={
                  semesterId === null && student
                    ? (semesterNames.get(student.semester_id) ?? `Semester #${student.semester_id}`)
                    : undefined
                }
                submissionLink={entry.submission_link}
                student={student ?? { full_name: 'Unknown student', net_id: '?' }}
                author={loaded.staffNames.get(entry.entered_by) ?? 'Unknown staff'}
              />
            )
          })}
        </ul>
      )}
    </section>
  )
}
