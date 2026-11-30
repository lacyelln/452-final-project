import { externalUrl, formatDate } from '../lib/format'
import HoverTip from './HoverTip'

interface Props {
  assignment: string
  date: string
  semester?: string // shown after the date; pass it only when All semesters is selected
  submissionLink: string
  notes?: string | null
  student?: { full_name: string; net_id: string } // pass it where the student isn't already obvious
  author: string // who wrote the entry
}

// One AI-use entry as a fixed-size card. Rendered inside a <ul className="history-list">.
export default function EntryCard({ assignment, date, semester, submissionLink, notes, student, author }: Props) {
  const url = externalUrl(submissionLink)

  return (
    <li>
      <div className="history-card-top">
        <strong>{assignment}</strong>
        {url && (
          <a
            className="entry-link"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open the submission for ${assignment} in a new tab`}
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
      <span>{semester ? `${formatDate(date)} · ${semester}` : formatDate(date)}</span>
      {student && (
        <span>
          Student: <HoverTip label={student.full_name} tip={`netId: ${student.net_id}`} />
        </span>
      )}
      <span>Written by: {author}</span>
      {notes && <p>{notes}</p>}
      {/* a link that isn't a usable web address is shown as plain text instead of an icon */}
      {!url && submissionLink.trim() && <p>Submission: {submissionLink}</p>}
    </li>
  )
}
