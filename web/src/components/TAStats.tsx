import { useEffect, useState } from 'react'
import { externalUrl, formatDate } from '../lib/format'
import { usePreferences } from '../lib/preferencesContext'
import type { ActionRecord, EditRow, EntryRecord } from '../lib/editHistory'
import { readAll } from '../lib/readAll'
import type { Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import ActionSummaryCard from './ActionSummaryCard'
import EditHistory from './EditHistory'
import EntryCard from './EntryCard'
import HoverTip from './HoverTip'

interface StaffRow {
  id: number
  first_name: string
  last_name: string
  active: boolean
}

type EntryRow = EntryRecord
type ActionRow = ActionRecord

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
  entriesById: Map<number, EntryRow>
  actionsById: Map<number, ActionRow>
  entryEdits: Map<number, EditRow[]> // edits each staff member made to entries, by who made them
  actionEdits: Map<number, EditRow[]>
  staffNames: Map<number, string>
}

// One record a staff member edited, with how many times they edited it and when last.
interface Edited<T> {
  record: T
  count: number
  lastEditedAt: string
}

function editedBy<T extends { id: number }>(rows: EditRow[], key: 'entry_id' | 'action_id', byId: Map<number, T>): Edited<T>[] {
  const groups = new Map<number, Edited<T>>()
  for (const row of rows) { // newest edit first, so the first one seen for a record is its latest
    const id = row[key]
    const record = id === undefined ? undefined : byId.get(id)
    if (!record) continue
    const existing = groups.get(record.id)
    if (existing) existing.count += 1
    else groups.set(record.id, { record, count: 1, lastEditedAt: row.changed_at })
  }
  return [...groups.values()]
}

function groupEdits(rows: EditRow[]): Map<number, EditRow[]> {
  const groups = new Map<number, EditRow[]>()
  for (const row of rows) groups.set(row.changed_by, [...(groups.get(row.changed_by) ?? []), row])
  return groups
}

function groupBy<T extends { entered_by: number }>(rows: T[]): Map<number, T[]> {
  const groups = new Map<number, T[]>()
  for (const row of rows) groups.set(row.entered_by, [...(groups.get(row.entered_by) ?? []), row])
  return groups
}

// Everything comes through rpc functions: read_staff (everyone, including deactivated staff who
// wrote older records), read_entries, read_actions, read_entry_history, read_action_history and
// read_students (by id list). Grouped by author (or by editor, for the history) here.
async function loadTAStats(semesterId: number | null): Promise<TAData> {
  const scope = semesterId === null ? {} : { p_semester_id: semesterId }
  const [staffResult, entries, actions, entryEditRows, actionEditRows] = await Promise.all([
    supabase.rpc('read_staff'),
    readAll<EntryRow>((from, to) => supabase.rpc('read_entries', scope).range(from, to)),
    readAll<ActionRow>((from, to) => supabase.rpc('read_actions', scope).range(from, to)),
    readAll<EditRow>((from, to) => supabase.rpc('read_entry_history', scope).range(from, to)),
    readAll<EditRow>((from, to) => supabase.rpc('read_action_history', scope).range(from, to)),
  ])
  if (staffResult.error) throw new Error(staffResult.error.message)

  const ids = [...new Set([...entries, ...actions].map((row) => row.student_id))]
  const students =
    ids.length === 0
      ? []
      : await readAll<StudentRow>((from, to) => supabase.rpc('read_students', { p_ids: ids }).range(from, to))

  const staff = (staffResult.data ?? []) as StaffRow[]
  return {
    staff,
    entries: groupBy(entries),
    actions: groupBy(actions),
    students: new Map(students.map((student) => [student.id, student])),
    entriesById: new Map(entries.map((entry) => [entry.id, entry])),
    actionsById: new Map(actions.map((action) => [action.id, action])),
    entryEdits: groupEdits(entryEditRows),
    actionEdits: groupEdits(actionEditRows),
    staffNames: new Map(staff.map((member) => [member.id, `${member.first_name} ${member.last_name}`])),
  }
}

function StaffRowCard({
  staff,
  entries,
  actions,
  editedEntries,
  editedActions,
  students,
  semesterNames,
  showSemester,
  staffNames,
}: {
  staff: StaffRow
  entries: EntryRow[]
  actions: ActionRow[]
  editedEntries: Edited<EntryRow>[]
  editedActions: Edited<ActionRow>[]
  students: Map<number, StudentRow>
  semesterNames: Map<number, string>
  showSemester: boolean
  staffNames: Map<number, string>
}) {
  const { viewMode } = usePreferences()
  const grid = viewMode === 'grid'
  const [open, setOpen] = useState(false)
  const [rendered, setRendered] = useState(false) // the cards are built the first time it opens, then kept so it can animate shut
  const [showEdited, setShowEdited] = useState(false) // list what they edited instead of what they wrote
  const [historyOf, setHistoryOf] = useState<{ kind: 'entry'; record: EntryRow } | { kind: 'action'; record: ActionRow } | null>(null)
  const name = `${staff.first_name} ${staff.last_name}`
  const panelId = `ta-history-${staff.id}`
  const semesterOf = (studentId: number) => {
    const id = students.get(studentId)?.semester_id
    return showSemester && id !== undefined ? (semesterNames.get(id) ?? `Semester #${id}`) : undefined
  }
  // Their own entries/actions, plus (when the box is ticked) the ones they only edited, newest first.
  // One they wrote and also edited appears once, with its edit note.
  const merge = <T extends { id: number; date: string }>(written: T[], edited: Edited<T>[]) => {
    const editById = new Map(edited.map((edit) => [edit.record.id, edit]))
    const rows = written.map((record) => ({ record, edit: showEdited ? editById.get(record.id) : undefined }))
    if (showEdited) {
      const writtenIds = new Set(written.map((record) => record.id))
      for (const edit of edited) if (!writtenIds.has(edit.record.id)) rows.push({ record: edit.record, edit })
    }
    return rows.sort((a, b) => b.record.date.localeCompare(a.record.date) || b.record.id - a.record.id)
  }
  const shownEntries = merge(entries, editedEntries).map(({ record, edit }) => ({ entry: record, edit }))
  const shownActions = merge(actions, editedActions).map(({ record, edit }) => ({ action: record, edit }))
  const editNote = (edit: Edited<EntryRow | ActionRow>) =>
    `Edited ${edit.count} ${edit.count === 1 ? 'time' : 'times'} · last ${formatDate(edit.lastEditedAt.slice(0, 10))} · written by ${staffNames.get(edit.record.entered_by) ?? 'Unknown staff'}`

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
      <div id={panelId} className={open ? 'reveal open' : 'reveal'} inert={!open}>
        <div className="reveal-inner">
          {rendered && (
            <div className="student-history ta-history">
              <label className="ta-edited-toggle">
                <input type="checkbox" checked={showEdited} onChange={(event) => setShowEdited(event.target.checked)} />
                Also show entries/actions they edited ({editedEntries.length + editedActions.length})
              </label>
              <section>
                <h4>AI-use entries ({shownEntries.length})</h4>
                {shownEntries.length === 0 ? (
                  <p className="muted">No entries to display</p>
                ) : (
                  grid ? (
                    <ul className="history-list card-grid">
                      {shownEntries.map(({ entry, edit }) => {
                        const student = students.get(entry.student_id)
                        return (
                          <EntryCard
                            key={entry.id}
                            assignment={entry.assignment}
                            date={entry.date}
                            semester={semesterOf(entry.student_id)}
                            submissionLink={entry.submission_link}
                            notes={entry.notes?.trim() || 'No notes'}
                            student={student}
                            author={staffNames.get(entry.entered_by) ?? 'Unknown staff'}
                            updatedBy={entry.updated_by === null ? null : (staffNames.get(entry.updated_by) ?? 'Unknown staff')}
                            updatedAt={entry.updated_at}
                            onViewHistory={entry.updated_at ? () => setHistoryOf({ kind: 'entry', record: entry }) : undefined}
                            footer={edit ? <span>{editNote(edit)}</span> : undefined}
                          />
                        )
                      })}
                    </ul>
                  ) : (
                    <ul className="ta-rows ta-rows-entries">
                      {shownEntries.map(({ entry, edit }) => {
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
                              {edit && <span>{editNote(edit)}</span>}
                              {entry.updated_at && (
                                <button type="button" className="history-link" onClick={() => setHistoryOf({ kind: 'entry', record: entry })}>View history</button>
                              )}
                            </div>
                            <p className={entry.notes?.trim() ? 'entry-notes' : 'entry-notes none'}>
                              {entry.notes?.trim() || 'No notes'}
                            </p>
                          </li>
                        )
                      })}
                    </ul>
                  )
                )}
              </section>
              <section>
                <h4>Actions ({shownActions.length})</h4>
                {shownActions.length === 0 ? (
                  <p className="muted">No actions to display</p>
                ) : (
                  grid ? (
                    <ul className="history-list card-grid">
                      {shownActions.map(({ action, edit }) => (
                        <ActionSummaryCard
                          key={action.id}
                          date={action.date}
                          semester={semesterOf(action.student_id)}
                          student={students.get(action.student_id)?.full_name ?? 'Unknown student'}
                          description={action.description}
                          author={staffNames.get(action.entered_by) ?? 'Unknown staff'}
                          updatedBy={action.updated_by === null ? null : (staffNames.get(action.updated_by) ?? 'Unknown staff')}
                          updatedAt={action.updated_at}
                          onViewHistory={action.updated_at ? () => setHistoryOf({ kind: 'action', record: action }) : undefined}
                          footer={edit ? <span>{editNote(edit)}</span> : undefined}
                        />
                      ))}
                    </ul>
                  ) : (
                    <ul className="ta-rows">
                      {shownActions.map(({ action, edit }) => {
                        const semester = semesterOf(action.student_id)
                        return (
                          <li key={action.id}>
                            <div className="ta-row-line">
                              <span>{formatDate(action.date)}</span>
                              {semester && <span>{semester}</span>}
                              <span>Student: {students.get(action.student_id)?.full_name ?? 'Unknown student'}</span>
                              {edit && <span>{editNote(edit)}</span>}
                              {action.updated_at && (
                                <button type="button" className="history-link" onClick={() => setHistoryOf({ kind: 'action', record: action })}>View history</button>
                              )}
                            </div>
                            <p className="entry-notes">{action.description}</p>
                          </li>
                        )
                      })}
                    </ul>
                  )
                )}
              </section>
            </div>
          )}
        </div>
      </div>
      {historyOf && <EditHistory kind={historyOf.kind} record={historyOf.record} staffNames={staffNames} onClose={() => setHistoryOf(null)} />}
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
                editedEntries={editedBy(ready.data!.entryEdits.get(staff.id) ?? [], 'entry_id', ready.data!.entriesById)}
                editedActions={editedBy(ready.data!.actionEdits.get(staff.id) ?? [], 'action_id', ready.data!.actionsById)}
                staffNames={ready.data!.staffNames}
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
