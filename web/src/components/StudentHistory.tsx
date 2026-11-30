import { externalUrl, formatDate } from '../lib/format'
import type { History } from '../lib/studentHistory'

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
            {history.entries.map((entry) => {
              const url = externalUrl(entry.submission_link)
              return (
                <li key={entry.id}>
                  <div className="history-card-top">
                    <strong>{entry.assignment}</strong>
                    {url && (
                      <a
                        className="entry-link"
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open the submission for ${entry.assignment} in a new tab`}
                        title={url}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                          <polyline points="15 3 21 3 21 9" />
                          <line x1="10" y1="14" x2="21" y2="3" />
                        </svg>
                      </a>
                    )}
                  </div>
                  <span>{when(entry.date, entry.student_id)}</span>
                  {entry.notes && <p>{entry.notes}</p>}
                  {/* a link that isn't a usable web address is shown as plain text instead of an icon */}
                  {!url && entry.submission_link.trim() && <p>Submission: {entry.submission_link}</p>}
                </li>
              )
            })}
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
