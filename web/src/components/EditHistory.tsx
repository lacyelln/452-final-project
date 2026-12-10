import { useEffect, useState } from 'react'
import { loadEditHistory, type ActionRecord, type EditRow, type EntryRecord } from '../lib/editHistory'
import { externalUrl, formatDate, formatTimestamp } from '../lib/format'
import PopupDialog from './PopupDialog'

// What a version of an entry or action looked like, in a form both kinds share.
interface Version {
  title: string
  date: string
  link?: string
  body: string | null
  resolved?: boolean
  writtenBy: number
  writtenAt: string
  replacedBy?: number // missing on the current version
  replacedAt?: string
}

function VersionCard({ version, staffNames, current }: { version: Version; staffNames: Map<number, string>; current: boolean }) {
  const name = (id: number) => staffNames.get(id) ?? 'Unknown staff'
  const url = version.link ? externalUrl(version.link) : null
  return (
    <li className={current ? 'edit-version current' : 'edit-version past'}>
      <div className="edit-version-top">
        <strong>{version.title}</strong>
        <span className="edit-version-tag">{current ? 'Current version' : 'Earlier version'}</span>
      </div>
      <span>{formatDate(version.date)}{version.resolved ? ' · Resolved' : ''}</span>
      {url && <a href={url} target="_blank" rel="noopener noreferrer">View submission</a>}
      <p className={version.body?.trim() ? 'edit-version-body' : 'edit-version-body none'}>{version.body?.trim() || 'No notes'}</p>
      <span>Written by {name(version.writtenBy)} · {formatTimestamp(version.writtenAt)}</span>
      {version.replacedBy !== undefined && version.replacedAt && (
        <span>Replaced by {name(version.replacedBy)} · {formatTimestamp(version.replacedAt)}</span>
      )}
    </li>
  )
}

// A popup showing every version of an entry or action, newest first: the current one, then a
// greyed copy of each version an edit replaced, with who wrote it and when.
export default function EditHistory({ kind, record, staffNames, onClose }: {
  kind: 'entry' | 'action'
  record: EntryRecord | ActionRecord
  staffNames: Map<number, string>
  onClose: () => void
}) {
  const [loaded, setLoaded] = useState<{ rows: EditRow[]; error: string | null; id: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    loadEditHistory(kind, record.id).then(
      (rows) => { if (!cancelled) setLoaded({ rows, error: null, id: record.id }) },
      (error: unknown) => {
        if (!cancelled) setLoaded({ rows: [], error: error instanceof Error ? error.message : 'Unable to load.', id: record.id })
      },
    )
    return () => { cancelled = true }
  }, [kind, record.id])

  const rows = loaded?.id === record.id ? loaded : null
  const entry = record as EntryRecord
  const action = record as ActionRecord
  const currentVersion: Version = {
    title: kind === 'entry' ? entry.assignment : 'Action',
    date: record.date,
    link: kind === 'entry' ? entry.submission_link : undefined,
    body: kind === 'entry' ? entry.notes : action.description,
    resolved: kind === 'entry' ? entry.resolved : undefined,
    writtenBy: record.updated_by ?? record.entered_by,
    writtenAt: record.updated_at ?? record.created_at,
  }
  const pastVersions: Version[] = (rows?.rows ?? []).map((row) => ({
    title: kind === 'entry' ? (row.assignment ?? '') : 'Action',
    date: row.date,
    link: kind === 'entry' ? row.submission_link : undefined,
    body: kind === 'entry' ? (row.notes ?? null) : (row.description ?? null),
    resolved: kind === 'entry' ? row.resolved : undefined,
    writtenBy: row.written_by,
    writtenAt: row.written_at,
    replacedBy: row.changed_by,
    replacedAt: row.changed_at,
  }))
  const heading = kind === 'entry' ? `Edit history for ${entry.assignment}` : 'Edit history for this action'

  return (
    <PopupDialog id={`edit-history-${kind}-${record.id}`} labelledBy={`edit-history-heading-${kind}-${record.id}`} className="edit-history" onClose={onClose}>
      <h4 id={`edit-history-heading-${kind}-${record.id}`}>{heading}</h4>
      <p className="muted">Originally written by {staffNames.get(record.entered_by) ?? 'Unknown staff'}. Newest version first.</p>
      {rows === null ? (
        <p className="muted" role="status">Loading history...</p>
      ) : rows.error ? (
        <p className="error" role="alert">Could not load the history: {rows.error}</p>
      ) : (
        <ul className="edit-versions">
          <VersionCard version={currentVersion} staffNames={staffNames} current />
          {pastVersions.map((version, index) => (
            <VersionCard key={index} version={version} staffNames={staffNames} current={false} />
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-secondary btn-small entry-details-close" onClick={onClose}>Close</button>
    </PopupDialog>
  )
}
