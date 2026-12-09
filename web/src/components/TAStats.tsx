import { useEffect, useState } from 'react'
import { externalUrl, formatDate } from '../lib/format'
import { readAll } from '../lib/readAll'
import type { Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import HoverTip from './HoverTip'

interface StaffRow {
  id: number
  first_name: string
  last_name: string
  active: boolean
}

interface EntryRow {
  id: number
  student_id: number
  assignment: string
  date: string
  notes: string | null
  submission_link: string
  entered_by: number
}

interface ActionRow {
  id: number
  student_id: number
  description: string
  date: string
  entered_by: number
}

interface StudentRow {
  id: number
  full_name: string
  net_id: string
  semester_id: number
}

interface TAData {
  staff: StaffRow[]
  entries: Map<number, EntryRow[]> // by the staff member who wrote them
  actions: Map<number, ActionRow[]>
  students: Map<number, StudentRow>
}

function groupBy<T extends { entered_by: number }>(rows: T[]): Map<number, T[]> {
  const groups = new Map<number, T[]>()
  for (const row of rows) groups.set(row.entered_by, [...(groups.get(row.entered_by) ?? []), row])
  return groups
}

// Everything comes through rpc functions: read_staff (everyone, including deactivated staff who
// wrote older records), read_entries, read_actions and read_students (by id list). Grouped by author here.
async function loadTAStats(semesterId: number | null): Promise<TAData> {
  const scope = semesterId === null ? {} : { p_semester_id: semesterId }
  const [staffResult, entries, actions] = await Promise.all([
    supabase.rpc('read_staff'),
    readAll<EntryRow>((from, to) => supabase.rpc('read_entries', scope).range(from, to)),
    readAll<ActionRow>((from, to) => supabase.rpc('read_actions', scope).range(from, to)),
  ])
  if (staffResult.error) throw new Error(staffResult.error.message)

  const ids = [...new Set([...entries, ...actions].map((row) => row.student_id))]
  const students =
    ids.length === 0
      ? []
      : await readAll<StudentRow>((from, to) => supabase.rpc('read_students', { p_ids: ids }).range(from, to))

  return {
    staff: (staffResult.data ?? []) as StaffRow[],
    entries: groupBy(entries),
    actions: groupBy(actions),
    students: new Map(students.map((student) => [student.id, student])),
  }
}

function StaffRowCard({
  staff,
  entries,
  actions,
  students,
  semesterNames,
  showSemester,
}: {
  staff: StaffRow
  entries: EntryRow[]
  actions: ActionRow[]
  students: Map<number, StudentRow>
  semesterNames: Map<number, string>
  showSemester: boolean
}) {
  const [open, setOpen] = useState(false)
  const [rendered, setRendered] = useState(false) // the cards are built the first time it opens, then kept so it can animate shut
  const name = `${staff.first_name} ${staff.last_name}`
  const panelId = `ta-history-${staff.id}`
  const semesterOf = (studentId: number) => {
    const id = students.get(studentId)?.semester_id
    return showSemester && id !== undefined ? (semesterNames.get(id) ?? `Semester #${id}`) : undefined
  }

  return (
    <li className="search-result">
      <div className="student-result-top">
        <div className="student-result-info">
          <strong>{name}</strong>
          {!staff.active && <span>Inactive</span>}
          <span>{entries.length} AI {entries.length === 1 ? 'entry' : 'entries'}</span>
          <span>{actions.length} {actions.length === 1 ? 'action' : 'actions'}</span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-small ta-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`See the entries and actions by ${name}`}
          onClick={() => {
            setRendered(true)
            setOpen((current) => !current)
          }}
        >
          See more <span aria-hidden="true" className="ta-chevron">▾</span>
        </button>
      </div>
      <div id={panelId} className={open ? 'ta-reveal open' : 'ta-reveal'} inert={!open}>
        <div className="ta-reveal-inner">
          {rendered && (
            <div className="student-history ta-history">
              <section>
                <h4>AI-use entries ({entries.length})</h4>
                {entries.length === 0 ? (
                  <p className="muted">No entries to display</p>
                ) : (
                  <ul className="ta-rows ta-rows-entries">
                    {entries.map((entry) => {
                      const student = students.get(entry.student_id)
                      const semester = semesterOf(entry.student_id)
                      const url = externalUrl(entry.submission_link)
                      return (
                        <li key={entry.id}>
                          <div className="ta-row-line">
                            <strong>{entry.assignment}</strong>
                            <span>{formatDate(entry.date)}</span>
                            {semester && <span>{semester}</span>}
                            {student && (
                              <span>
                                Student: <HoverTip label={student.full_name} tip={`netId: ${student.net_id}`} />
                              </span>
                            )}
                            {url && (
                              <span>
                                <a href={url} target="_blank" rel="noopener noreferrer">View submission</a>
                              </span>
                            )}
                          </div>
                          <p className={entry.notes?.trim() ? 'entry-notes' : 'entry-notes none'}>
                            {entry.notes?.trim() || 'No notes'}
                          </p>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
              <section>
                <h4>Actions ({actions.length})</h4>
                {actions.length === 0 ? (
                  <p className="muted">No actions to display</p>
                ) : (
                  <ul className="ta-rows">
                    {actions.map((action) => {
                      const semester = semesterOf(action.student_id)
                      return (
                        <li key={action.id}>
                          <div className="ta-row-line">
                            <span>{formatDate(action.date)}</span>
                            {semester && <span>{semester}</span>}
                            <span>Student: {students.get(action.student_id)?.full_name ?? 'Unknown student'}</span>
                          </div>
                          <p className="entry-notes">{action.description}</p>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </li>
  )
}

// Who has recorded the most AI entries, and the average per staff member (rounded down).
function TASummary({ data }: { data: TAData }) {
  const counts = data.staff.map((staff) => ({
    name: `${staff.first_name} ${staff.last_name}`,
    entries: data.entries.get(staff.id)?.length ?? 0,
  }))
  const most = Math.max(...counts.map((item) => item.entries))
  const leaders = counts.filter((item) => item.entries === most).map((item) => item.name)
  const average = Math.floor(counts.reduce((sum, item) => sum + item.entries, 0) / counts.length)

  return (
    <div className="stats-totals ta-totals" aria-label="TA statistics">
      <div className="student-stat">
        <strong>{most === 0 ? '—' : leaders.join(', ')}</strong>
        <span>Most AI Entries ({most})</span>
      </div>
      <div className="student-stat">
        <strong>{average}</strong>
        <span>Average AI Entries per TA</span>
      </div>
    </div>
  )
}

// Every staff member with how many AI entries and actions they have recorded (in the chosen
// semester, or all of them); "See more" drops down the entries and actions themselves.
export default function TAStats({ semesters, semesterId }: { semesters: Semester[]; semesterId: number | null }) {
  const [loaded, setLoaded] = useState<{ semesterId: number | null; data: TAData | null; error: string | null } | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadTAStats(semesterId).then(
      (data) => { if (!cancelled) setLoaded({ semesterId, data, error: null }) },
      (error: unknown) => {
        if (!cancelled) setLoaded({ semesterId, data: null, error: error instanceof Error ? error.message : 'Unable to load.' })
      },
    )
    return () => { cancelled = true }
  }, [semesterId, retryKey])

  const semesterName = semesters.find((semester) => semester.id === semesterId)?.name ?? 'All semesters'
  const semesterNames = new Map(semesters.map((semester) => [semester.id, semester.name]))
  const ready = loaded !== null && loaded.semesterId === semesterId ? loaded : null

  return (
    <div className="stats-page">
      <header>
        <h2>TA Stats</h2>
        <p className="muted">Semester: {semesterName}</p>
      </header>
      {ready === null ? (
        <p className="muted" role="status">Loading TA stats...</p>
      ) : ready.error || ready.data === null ? (
        <div className="stats-error">
          <p className="error" role="alert">Could not load TA stats: {ready.error}</p>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => {
            setLoaded(null)
            setRetryKey((key) => key + 1)
          }}>Try again</button>
        </div>
      ) : ready.data.staff.length === 0 ? (
        <p className="muted">No staff to display</p>
      ) : (
        <>
          <TASummary data={ready.data} />
          <ul className="result-list">
            {ready.data.staff.map((staff) => (
              <StaffRowCard
                key={staff.id}
                staff={staff}
                entries={ready.data!.entries.get(staff.id) ?? []}
                actions={ready.data!.actions.get(staff.id) ?? []}
                students={ready.data!.students}
                semesterNames={semesterNames}
                showSemester={semesterId === null}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
