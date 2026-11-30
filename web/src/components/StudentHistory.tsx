import { formatDate } from '../lib/format'
import type { History } from '../lib/studentHistory'
import EntryCard from './EntryCard'

// The loaded entries and actions for one student (loading is done by the card that shows this).
// showSemester: label each item with its semester (only wanted when All semesters is selected).
export default function StudentHistory({ history, showSemester }: { history: History; showSemester: boolean }) {
  const when = (date: string, studentId: number) =>
    showSemester ? `${formatDate(date)} · ${history.semesterByStudent.get(studentId)}` : formatDate(date)

  return (
    <div className="student-history">
      <section>
        <h4>AI-use entries ({history.entryCount})</h4>
        {history.entryCount > history.entries.length && (
          <p className="muted">Showing the latest {history.entries.length} of {history.entryCount} entries.</p>
        )}
        {history.entries.length === 0 ? (
          <p className="muted">No entries to display</p>
        ) : (
          <ul className="history-list">
            {history.entries.map((entry) => (
              <EntryCard
                key={entry.id}
                assignment={entry.assignment}
                date={entry.date}
                semester={showSemester ? history.semesterByStudent.get(entry.student_id) : undefined}
                submissionLink={entry.submission_link}
                notes={entry.notes}
                author={history.staffNames.get(entry.entered_by) ?? 'Unknown staff'}
              />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h4>Actions ({history.actionCount})</h4>
        {history.actionCount > history.actions.length && (
          <p className="muted">Showing the latest {history.actions.length} of {history.actionCount} actions.</p>
        )}
        {history.actions.length === 0 ? (
          <p className="muted">No actions to display</p>
        ) : (
          <ul className="history-list">
            {history.actions.map((action) => (
              <li key={action.id}>
                <span>{when(action.date, action.student_id)}</span>
                <p>{action.description}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
