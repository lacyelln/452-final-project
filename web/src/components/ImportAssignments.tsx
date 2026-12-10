import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { assignmentKey } from '../lib/assignment'
import { loadAssignments } from '../lib/assignments'
import { parseAssignmentHeaders, type SkippedAssignment } from '../lib/assignmentImport'
import { supabase } from '../lib/supabase'

// Imports the list of assignments from a Canvas gradebook export, for the Add AI Entry dropdown.
// Not tied to a semester. Only the column headers are read; student rows are ignored. Importing
// again later just adds assignments that aren't in the list yet. Goes through read_assignments
// and create_assignments_bulk.
export default function ImportAssignments() {
  const [file, setFile] = useState<{ name: string; assignments: string[]; skipped: SkippedAssignment[] } | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [existing, setExisting] = useState<{ keys: Set<string>; count: number } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [version, setVersion] = useState(0) // bump to reload what's already imported
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [done, setDone] = useState<{ added: number; alreadyThere: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    loadAssignments().then(
      (rows) => { if (!cancelled) setExisting({ keys: new Set(rows.map((row) => assignmentKey(row.name))), count: rows.length }) },
      (error: unknown) => { if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Unable to load assignments.') },
    )
    return () => { cancelled = true }
  }, [version])

  const split = useMemo(() => {
    if (!file || !existing) return null
    const isNew = (name: string) => !existing.keys.has(assignmentKey(name))
    return { added: file.assignments.filter(isNew), already: file.assignments.filter((name) => !isNew(name)) }
  }, [file, existing])

  async function takeFile(chosen: File | undefined) {
    if (!chosen) return
    setDone(null)
    setImportError(null)
    const parsed = parseAssignmentHeaders(await chosen.text())
    if ('error' in parsed) {
      setFile(null)
      setFileError(parsed.error)
      return
    }
    setFileError(null)
    setFile({ name: chosen.name, ...parsed })
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    void takeFile(event.dataTransfer.files[0])
  }

  function reset() {
    setFile(null)
    setFileError(null)
    setImportError(null)
  }

  async function runImport() {
    if (!split || split.added.length === 0) return
    setImporting(true)
    setImportError(null)
    const { data, error } = await supabase.rpc('create_assignments_bulk', { p_names: split.added })
    setImporting(false)
    if (error) {
      setImportError(error.message)
      return
    }
    setDone({ added: ((data ?? []) as unknown[]).length, alreadyThere: split.already.length })
    setFile(null)
    setVersion((current) => current + 1)
  }

  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  return (
    <section>
      <h3>Import assignments from Canvas</h3>

      <ol className="import-steps">
        <li>
          In Canvas, go to <strong>Gradebook → Export → Export Entire Gradebook</strong> (the same file as the student import).
        </li>
        <li>Browse to the CSV, or drag and drop it below. Only its column headers are used.</li>
        <li>
          Canvas ids and descriptions are removed (“Homework 1a - Intro to Bit (1466549)” becomes “Homework 1a”). Labs, syllabus
          quizzes, lecture quizzes, the course completion survey, the practice final, the final exam instructions and “Review”
          columns are skipped.
        </li>
        <li>Importing again later only adds assignments that aren't in the list yet.</li>
      </ol>

      {existing && <p className="muted">{plural(existing.count, 'assignment is', 'assignments are')} in the list now.</p>}
      {loadError && <p className="error" role="alert">Could not load the current list: {loadError}</p>}

      {done && (
        <p className="import-success" role="status">
          Added {plural(done.added, 'new assignment', 'new assignments')}.
          {done.alreadyThere > 0 && ` ${done.alreadyThere} were already in the list.`}
        </p>
      )}

      <label
        className={dragging ? 'dropzone dragging' : 'dropzone'}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          type="file"
          accept=".csv,text/csv"
          className="visually-hidden"
          onChange={(event) => {
            void takeFile(event.target.files?.[0])
            event.target.value = '' // lets the same file be chosen again
          }}
        />
        <strong>{file ? file.name : 'Drag and drop the CSV here'}</strong>
        <span>{file ? 'Drop or choose another file to replace it' : 'or click to browse'}</span>
      </label>

      {fileError && (
        <p className="error" role="alert">
          {fileError}
          <br />
          <span className="import-hint">The first four columns must be Student, ID, SIS Login ID and Section.</span>
        </p>
      )}
      {file && !existing && !loadError && <p className="muted" role="status">Checking the current list...</p>}

      {file && split && (
        <div className="import-preview">
          <h4>
            {plural(split.added.length, 'new assignment', 'new assignments')} will be added
            {split.already.length > 0 && ` (${split.already.length} already in the list)`}
          </h4>

          {split.added.length > 0 && (
            <ul className="assignment-list" aria-label="Assignments to add">
              {split.added.map((name) => <li key={name}>{name}</li>)}
            </ul>
          )}

          {file.skipped.length > 0 && (
            <details className="import-skipped">
              <summary>{plural(file.skipped.length, 'column', 'columns')} skipped</summary>
              <ul className="assignment-list">
                {file.skipped.map((item) => <li key={item.name}>{item.name}</li>)}
              </ul>
            </details>
          )}

          {importError && <p className="error" role="alert">Import failed, nothing was added: {importError}</p>}

          <div className="import-actions">
            <button type="button" className="btn btn-small" disabled={importing || split.added.length === 0} onClick={runImport}>
              {importing ? 'Importing...' : `Import ${plural(split.added.length, 'assignment', 'assignments')}`}
            </button>
            <button type="button" className="btn btn-secondary btn-small" disabled={importing} onClick={reset}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
