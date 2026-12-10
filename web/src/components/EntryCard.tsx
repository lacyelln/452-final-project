import { externalUrl, formatDate, localDay } from '../lib/format'
import type { ReactNode } from 'react'
import AuthorLine from './AuthorLine'
import HoverTip from './HoverTip'

interface Props {
  assignment: string
  date: string
  semester?: string // shown after the date; pass it only when All semesters is selected
  submissionLink: string
  notes?: string | null
  student?: { full_name: string; net_id: string } // pass it where the student isn't already obvious
  author: string // who wrote the entry
  updatedBy?: string | null // who edited it last (shown instead of the author once it has been edited)
  updatedAt?: string | null
  onViewHistory?: () => void // shows a View history button when given
  footer?: ReactNode // buttons along the bottom of the card (grid view)
  className?: string
}

// One AI-use entry as a fixed-size card. Rendered inside a <ul className="history-list">.
export default function EntryCard({ assignment, date, semester, submissionLink, notes, student, author, updatedBy = null, updatedAt = null, onViewHistory, footer, className }: Props) {
  const url = externalUrl(submissionLink)
  const shownDate = updatedAt ? localDay(updatedAt) : date // once edited, the card shows the day it was last updated

  return (
    <li className={className}>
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
      <span>{semester ? `${formatDate(shownDate)} · ${semester}` : formatDate(shownDate)}</span>
      {student && (
        <span>
          Student: <HoverTip label={student.full_name} tip={`netId: ${student.net_id}`} />
        </span>
      )}
      <AuthorLine writtenBy={author} updatedBy={updatedBy} updatedAt={updatedAt} />
      {onViewHistory && <button type="button" className="history-link" onClick={onViewHistory}>View history</button>}
      {notes && <p>{notes}</p>}
      {footer && <div className="card-footer">{footer}</div>}
    </li>
  )
}
