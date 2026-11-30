import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

interface HistoryEntry {
  id: number
  student_id: number
  assignment: string
  date: string
  notes: string | null
  submission_link: string
}

interface HistoryAction {
  id: number
  student_id: number
  description: string
  date: string
}

interface History {
  entries: HistoryEntry[]
  entryCount: number
  actions: HistoryAction[]
  actionCount: number
  semesterByStudent: Map<number, string>
}

const HISTORY_LIMIT = 50

export default function StudentHistory({ netId }: { netId: string }) {
  const [history, setHistory] = useState<History | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function loadHistory() {
      setHistory(null)
      setError(null)

      try {
        // Every semester's row for this net ID (read_students with only p_net_id).
        const studentsResult = await supabase.rpc('read_students', { p_net_id: netId })
        if (studentsResult.error) throw new Error(studentsResult.error.message)
        const students = (studentsResult.data ?? []) as { id: number; semester_id: number }[]
        if (students.length === 0) throw new Error('No student records found for this Net ID.')

        // Semester names, plus each of those rows' entries and actions.
        const [semesterResult, entryResults, actionResults] = await Promise.all([
          supabase.rpc('read_semesters'),
          Promise.all(students.map((student) => supabase.rpc('read_entries_for_student', { p_student_id: student.id }))),
          Promise.all(students.map((student) => supabase.rpc('read_actions_for_student', { p_student_id: student.id }))),
        ])

        if (semesterResult.error) throw new Error(semesterResult.error.message)
        for (const result of [...entryResults, ...actionResults]) {
          if (result.error) throw new Error(result.error.message)
        }

        const newestFirst = (a: { date: string; id: number }, b: { date: string; id: number }) =>
          b.date.localeCompare(a.date) || b.id - a.id
        const allEntries = entryResults.flatMap((result) => (result.data ?? []) as HistoryEntry[]).sort(newestFirst)
        const allActions = actionResults.flatMap((result) => (result.data ?? []) as HistoryAction[]).sort(newestFirst)

        const semesterNames = new Map(
          ((semesterResult.data ?? []) as { id: number; name: string }[]).map((semester) => [semester.id, semester.name]),
        )
        const semesterByStudent = new Map(students.map((student) => [
          student.id,
          semesterNames.get(student.semester_id) ?? `Semester #${student.semester_id}`,
        ]))

        if (active) {
          setHistory({
            entries: allEntries.slice(0, HISTORY_LIMIT),
            entryCount: allEntries.length,
            actions: allActions.slice(0, HISTORY_LIMIT),
            actionCount: allActions.length,
            semesterByStudent,
          })
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load history.')
      }
    }

    void loadHistory()
    return () => { active = false }
  }, [netId])

  if (error) return <p className="error" role="alert">Could not load stats and history: {error}</p>
  if (!history) return <p className="muted" role="status">Loading stats and history...</p>

  return (
    <div className="student-history">
      <p className="muted">All semesters for {netId}</p>
      <div className="history-stats">
        <span><strong>{history.entryCount}</strong> AI-use {history.entryCount === 1 ? 'entry' : 'entries'}</span>
        <span><strong>{history.actionCount}</strong> {history.actionCount === 1 ? 'action' : 'actions'}</span>
      </div>

      <section>
        <h4>AI-use entries</h4>
        {history.entryCount > history.entries.length && (
          <p className="muted">Showing the latest {history.entries.length} of {history.entryCount} entries.</p>
        )}
        {history.entries.length === 0 ? <p className="muted">No AI-use entries recorded.</p> : (
          <ul className="history-list">
            {history.entries.map((entry) => (
              <li key={entry.id}>
                <strong>{entry.assignment}</strong>
                <span>{entry.date} · {history.semesterByStudent.get(entry.student_id)}</span>
                {entry.notes && <p>{entry.notes}</p>}
                <p>Submission: {entry.submission_link}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h4>Actions</h4>
        {history.actionCount > history.actions.length && (
          <p className="muted">Showing the latest {history.actions.length} of {history.actionCount} actions.</p>
        )}
        {history.actions.length === 0 ? <p className="muted">No actions recorded.</p> : (
          <ul className="history-list">
            {history.actions.map((action) => (
              <li key={action.id}>
                <span>{action.date} · {history.semesterByStudent.get(action.student_id)}</span>
                <p>{action.description}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
