import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { parseCanvasGradebook, resolveRows, type CanvasRow, type ExistingStudent } from '../lib/canvasImport'
import { readAll } from '../lib/readAll'
import { formatSectionList } from '../lib/sections'
import type { Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import Dropdown from './Dropdown'

// Imports a class roster from a Canvas gradebook export into one semester: choose the semester,
// give it the CSV, look over exactly what will be added or updated, then confirm. New students are
// added and students already in the semester get their sections brought up to date, so a newer
// export after sections change can simply be uploaded again. Everything is read and written through
// rpc functions: read_semesters, read_students and create_students_bulk.
export default function ImportSettings({ onImported }: { onImported: () => void }) {
  const [semesters, setSemesters] = useState<Semester[] | null>(null)
  const [semesterId, setSemesterId] = useState<number | null>(null)
  const [file, setFile] = useState<{ name: string; rows: CanvasRow[] } | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  // the students already in the chosen semester, so the preview can tell new students from updates
  const [existing, setExisting] = useState<{
    semesterId: number
    students: Map<string, ExistingStudent>
    error: string | null
  } | null>(null)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [done, setDone] = useState<{ added: number; updated: number; semester: string; unchanged: number } | null>(null)

  useEffect(() => {
    let cancelled = false
    supabase.rpc('read_semesters').then(({ data }) => {
      if (cancelled) return
      const list = (data ?? []) as Semester[]
      setSemesters(list)
      setSemesterId((current) => current ?? list[0]?.id ?? null) // newest semester to start
    })
    return () => {
      cancelled = true
    }
  }, [])

  const hasFile = file !== null
  useEffect(() => {
    if (semesterId === null || !hasFile) return
    let cancelled = false
    readAll<ExistingStudent & { net_id: string }>((from, to) =>
      supabase.rpc('read_students', { p_semester_id: semesterId }).range(from, to),
    ).then(
      (rows) => {
        if (!cancelled) {
          setExisting({ semesterId, students: new Map(rows.map((row) => [row.net_id, row])), error: null })
        }
      },
      (error: unknown) => {
        if (!cancelled) {
          setExisting({
            semesterId,
            students: new Map(),
            error: error instanceof Error ? error.message : 'Unknown error',
          })
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [semesterId, hasFile])

  const semester = semesters?.find((s) => s.id === semesterId)
  const existingReady = existing !== null && existing.semesterId === semesterId

  // What the import would do right now. Recomputed if you switch semester (its section lists decide
  // how each student's sections are read), so the preview always matches what will be inserted.
  const preview = useMemo(() => {
    if (!file || !semester || !existing || existing.semesterId !== semester.id || existing.error) return null
    return resolveRows(
      file.rows,
      {
        lecture: semester.lecture_sections ?? [],
        lab: semester.lab_sections ?? [],
        online: semester.online_sections ?? [],
      },
      existing.students,
    )
  }, [file, semester, existing])

  async function takeFile(chosen: File | undefined) {
    if (!chosen) return
    setDone(null)
    setImportError(null)
    const parsed = parseCanvasGradebook(await chosen.text())
    if ('error' in parsed) {
      setFile(null)
      setFileError(parsed.error)
      return
    }
    setFileError(null)
    setFile({ name: chosen.name, rows: parsed.rows })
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
    setDone(null)
  }

  async function runImport() {
    if (!preview || !semester) return
    setImporting(true)
    setImportError(null)
    const students = preview.students.map((s) => ({
      full_name: s.full_name,
      net_id: s.net_id,
      lecture_section: s.lecture_section,
      lab_section: s.lab_section,
      online: s.online,
    }))
    const { data, error } = await supabase.rpc('create_students_bulk', {
      p_semester_id: semester.id,
      p_students: students,
    })
    setImporting(false)
    if (error) {
      setImportError(error.message)
      return
    }
    // what actually changed, from the preview we confirmed (a student changed meanwhile by someone
    // else would simply come back as not changed, so the totals use what the database returned)
    const written = ((data ?? []) as unknown[]).length
    const added = Math.min(counts.added, written)
    setDone({ added, updated: written - added, semester: semester.name, unchanged: preview.unchanged })
    setFile(null)
    onImported()
  }

  const noSections = semester !== undefined && (semester.lecture_sections ?? []).length === 0
  const counts = {
    added: preview?.students.filter((s) => s.status === 'new').length ?? 0,
    updated: preview?.students.filter((s) => s.status === 'update').length ?? 0,
  }
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

  return (
    <section>
      <h3>Import students from Canvas</h3>

      <ol className="import-steps">
        <li>
          In Canvas, go to <strong>Gradebook → Export → Export Entire Gradebook</strong>. This downloads a large CSV
          file.
        </li>
        <li>Choose the semester to add the students to.</li>
        <li>Browse to the CSV, or drag and drop it below. You'll see what will be added or changed before anything is saved.</li>
        <li>Importing again later (after students change sections) updates the students already there instead of duplicating them.</li>
      </ol>

      {done && (
        <p className="import-success" role="status">
          {done.semester}: added {plural(done.added, 'new student', 'new students')} and updated{' '}
          {plural(done.updated, 'existing student', 'existing students')}.
          {done.unchanged > 0 && ` ${done.unchanged} already matched and were left alone.`}
        </p>
      )}

      {semesters === null ? (
        <p className="muted" role="status">Loading...</p>
      ) : semesters.length === 0 ? (
        <p className="muted">There are no semesters yet. Add one in the Semesters tab first.</p>
      ) : (
        <>
          <div className="import-semester">
            <span>Semester</span>
            <Dropdown
              label="Semester to import into"
              options={semesters.map((s) => ({ label: s.name }))}
              value={Math.max(0, semesters.findIndex((s) => s.id === semesterId))}
              onChange={(index) => setSemesterId(semesters[index].id)}
            />
          </div>

          {semester && (
            <p className="muted import-sections">
              Lecture sections: {formatSectionList(semester.lecture_sections)} · Lab sections:{' '}
              {formatSectionList(semester.lab_sections)} · Online sections: {formatSectionList(semester.online_sections)}
            </p>
          )}
          {noSections && (
            <p className="notice">
              This semester has no lecture sections yet, so no student can be matched to a section. Add them under
              Semesters → Edit first.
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
          {existing?.error && existingReady && (
            <p className="error" role="alert">Could not check which students are already in this semester: {existing.error}</p>
          )}
          {file && !existingReady && <p className="muted" role="status">Checking this semester...</p>}

          {preview && semester && (
            <div className="import-preview">
              <h4>
                {counts.added} new {counts.added === 1 ? 'student' : 'students'} will be added to {semester.name}
                {counts.updated > 0 && `, and ${plural(counts.updated, 'existing student', 'existing students')} will be updated`}
              </h4>
              {preview.unchanged > 0 && (
                <p className="muted import-unchanged">
                  {plural(preview.unchanged, 'student is', 'students are')} already up to date and will be left alone.
                </p>
              )}

              {preview.students.length > 0 && (
                <div className="import-table-wrap">
                  <table className="import-table">
                    <thead>
                      <tr>
                        <th>Full name</th>
                        <th>Net ID</th>
                        <th>Lecture</th>
                        <th>Lab</th>
                        <th>Online</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.students.map((student) => (
                        <tr key={student.line}>
                          <td>{student.full_name}</td>
                          <td>{student.net_id}</td>
                          <td>{student.lecture_section}</td>
                          <td>{student.lab_section ?? '—'}</td>
                          <td>{student.online ? 'Yes' : 'No'}</td>
                          <td className={student.status === 'update' ? 'import-status update' : 'import-status'}>
                            {student.status === 'new' ? 'New' : `Update: ${student.changes.join(', ')}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {preview.skipped.length > 0 && (
                <details className="import-skipped" open={preview.students.length === 0}>
                  <summary>
                    {preview.skipped.length} {preview.skipped.length === 1 ? 'row' : 'rows'} will be skipped
                  </summary>
                  <ul>
                    {preview.skipped.map((row) => (
                      <li key={row.line}>
                        <strong>Row {row.line}:</strong> {row.label} — {row.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {importError && <p className="error" role="alert">Import failed, nothing was added: {importError}</p>}

              <div className="import-actions">
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={importing || preview.students.length === 0}
                  onClick={runImport}
                >
                  {importing
                    ? 'Importing...'
                    : counts.updated > 0
                      ? `Add ${counts.added}, update ${counts.updated}`
                      : `Import ${plural(counts.added, 'student', 'students')}`}
                </button>
                <button type="button" className="btn btn-secondary btn-small" disabled={importing} onClick={reset}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
