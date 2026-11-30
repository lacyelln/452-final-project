import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

interface Semester {
  id: number
  name: string
}

interface Student {
  id: number
  full_name: string
  net_id: string
  semester_id: number
}

interface EntryRow {
  assignment: string
  student_id: number
}

interface Assignment {
  key: string
  name: string
  students: Student[]
}

interface AssignmentData {
  assignments: Assignment[]
  semesters: Semester[]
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

// Entries whose assignment matches the search, grouped by assignment name, with the students
// who have one. Every query goes through an rpc: read_entries, read_students, read_semesters.
async function loadAssignments(searchTerm: string, signal: AbortSignal): Promise<AssignmentData> {
  const entries = await readAll<EntryRow>((from, to) =>
    supabase.rpc('read_entries', { p_assignment: searchTerm }).range(from, to).abortSignal(signal),
  )
  if (entries.length === 0) return { assignments: [], semesters: [] }

  // Only the students these entries are about (read_students with p_ids), not every student.
  const studentIds = [...new Set(entries.map((entry) => entry.student_id))]
  const [studentRows, semesterResult] = await Promise.all([
    readAll<Student>((from, to) => supabase.rpc('read_students', { p_ids: studentIds }).range(from, to).abortSignal(signal)),
    supabase.rpc('read_semesters').abortSignal(signal),
  ])
  if (semesterResult.error) throw new Error(semesterResult.error.message)

  const students = new Map(studentRows.map((student) => [student.id, student]))
  const semesters = (semesterResult.data ?? []) as Semester[]

  const semesterIds = new Set(semesters.map((semester) => semester.id))
  const needed = new Set(entries.map((entry) => entry.student_id))
  for (const id of needed) {
    const student = students.get(id)
    if (!student) throw new Error('Could not find a student needed for these statistics.')
    if (!semesterIds.has(student.semester_id)) throw new Error('Could not load every semester needed for these statistics.')
  }

  const groups = new Map<string, { name: string; students: Map<number, Student> }>()
  for (const entry of entries) {
    const name = entry.assignment.trim()
    const key = name.toLowerCase()
    let group = groups.get(key)
    if (!group) {
      group = { name: name || '(Unnamed assignment)', students: new Map() }
      groups.set(key, group)
    }
    const student = students.get(entry.student_id)
    if (!student) throw new Error('Could not find a student needed for these statistics.')
    group.students.set(student.id, student)
  }

  return {
    assignments: [...groups.entries()]
      .map(([key, group]) => ({
        key,
        name: group.name,
        students: [...group.students.values()].sort((a, b) => a.full_name.localeCompare(b.full_name)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    semesters,
  }
}

// semesterId is the home page's semester setting (null = All semesters).
function AssignmentDashboard({
  assignment,
  semesters,
  semesterId,
}: {
  assignment: Assignment
  semesters: Semester[]
  semesterId: number | null
}) {
  const semesterNames = new Map(semesters.map((semester) => [semester.id, semester.name]))
  const students = semesterId === null
    ? assignment.students
    : assignment.students.filter((student) => student.semester_id === semesterId)

  return (
    <article className="assignment-dashboard">
      <header className="assignment-dashboard-header">
        <h4>{assignment.name}</h4>
        <span className="muted">{semesterId === null ? 'All semesters' : (semesterNames.get(semesterId) ?? `Semester #${semesterId}`)}</span>
      </header>

      <div className="assignment-metrics">
        <div className="assignment-metric">
          <strong>{students.length}</strong>
          <span>Students with recorded AI-use entries</span>
        </div>
        <div className="assignment-metric">
          <strong>Not available</strong>
          <span>Actions taken</span>
        </div>
        <div className="assignment-metric">
          <strong>Not available</strong>
          <span>Average grade</span>
        </div>
      </div>

      <p className="muted">Actions are not linked to assignments, and grades are not stored yet.</p>
      <section className="assignment-students">
        <h5>Students with recorded entries</h5>
        {students.length === 0 ? (
          <p className="muted">No students have recorded entries for this assignment{semesterId === null ? '' : ' in this semester'}.</p>
        ) : (
          <ul>
            {students.map((student) => (
              <li key={student.id}>
                <strong>{student.full_name}</strong>
                <span>{student.net_id}{semesterId === null ? ` · ${semesterNames.get(student.semester_id) ?? `Semester #${student.semester_id}`}` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  )
}

export default function AssignmentStats({ searchTerm, semesterId }: { searchTerm: string; semesterId: number | null }) {
  const [result, setResult] = useState<AssignmentData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    loadAssignments(searchTerm, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult(data)
      },
      (loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load assignment statistics.')
        }
      },
    )

    return () => controller.abort()
  }, [searchTerm])

  return (
    <section className="assignment-stats" aria-labelledby="assignment-stats-title" aria-live="polite">
      <h3 id="assignment-stats-title">Assignment statistics</h3>
      <p className="muted">Assignments matching “{searchTerm}”. Names differing only in capitalization are grouped together.</p>
      {error ? (
        <p className="error" role="alert">Could not load assignment statistics: {error}</p>
      ) : result === null ? (
        <p className="muted" role="status">Loading assignment statistics...</p>
      ) : result.assignments.length === 0 ? (
        <p className="muted">No matching AI-use entries found.</p>
      ) : (
        result.assignments.map((assignment) => (
          <AssignmentDashboard key={assignment.key} assignment={assignment} semesters={result.semesters} semesterId={semesterId} />
        ))
      )}
    </section>
  )
}
