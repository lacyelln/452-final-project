import type { ReactNode } from 'react'
import { formatDate, localDay } from '../lib/format'
import AuthorLine from './AuthorLine'

// One action as a card, to sit next to entry cards in the grid view. Rendered inside a <ul className="history-list card-grid">.
export default function ActionSummaryCard({ date, semester, student, description, author, updatedBy, updatedAt, onViewHistory, footer }: {
  date: string
  semester?: string // pass it only when All semesters is selected
  student?: ReactNode // pass it where the student isn't already obvious
  description: string
  author?: string // shown only once the action has been edited, as "Last updated by"
  updatedBy: string | null
  updatedAt: string | null
  onViewHistory?: () => void
  footer?: ReactNode
}) {
  const shownDate = updatedAt ? localDay(updatedAt) : date // once edited, the card shows the day it was last updated
  return (
    <li className="action-summary-card">
      <div className="history-card-top">
        <strong>Action</strong>
      </div>
      <span>{semester ? `${formatDate(shownDate)} · ${semester}` : formatDate(shownDate)}</span>
      {student && <span>Student: {student}</span>}
      {updatedAt && author !== undefined && <AuthorLine writtenBy={author} updatedBy={updatedBy} updatedAt={updatedAt} />}
      <p>{description}</p>
      {(onViewHistory || footer) && (
        <div className="card-footer">
          {footer}
          {onViewHistory && <button type="button" className="history-link" onClick={onViewHistory}>View history</button>}
        </div>
      )}
    </li>
  )
}
