import { useEffect, useState, type FormEvent } from 'react'
import { formatSectionList, parseSectionList } from '../lib/sections'
import type { Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import AddToggle from './AddToggle'
import { useConfirm } from '../lib/useConfirm'

interface RpcError {
  message: string
  code?: string
}

interface EditForm {
  id: number
  name: string
  lecture: string // comma-separated section numbers
  lab: string
  online: string
}

// Add, edit and delete semesters through create_semester, update_semester and delete_semester
// (the list itself comes from read_semesters). Besides its name, a semester keeps the lists of
// lecture, lab and online section numbers, which the Canvas import uses to sort students' sections.
export default function SemesterSettings({ onChanged }: { onChanged: () => void }) {
  const [version, setVersion] = useState(0) // bump to reload the list
  const [loaded, setLoaded] = useState<{ version: number; rows: Semester[]; error: string | null } | null>(null)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false) // is the add box open
  const [edit, setEdit] = useState<EditForm | null>(null)
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState<string | null>(null) // an error not tied to one semester (adding)
  const [rowError, setRowError] = useState<{ id: number; text: string } | null>(null) // shown inside that semester's card
  const { confirm, dialog } = useConfirm()

  useEffect(() => {
    let cancelled = false
    supabase.rpc('read_semesters').then(({ data, error }) => {
      if (!cancelled) setLoaded({ version, rows: (data ?? []) as Semester[], error: error?.message ?? null })
    })
    return () => {
      cancelled = true
    }
  }, [version])

  const loading = loaded === null || loaded.version !== version

  // Runs one rpc call; on success reloads this list and tells the navbar. Returns whether it worked.
  // An error is shown inside the card of `rowId` when given, otherwise above the list.
  async function act(
    call: () => PromiseLike<{ error: RpcError | null }>,
    rowId?: number,
    describeError: (error: RpcError) => string = (error) => error.message,
  ): Promise<boolean> {
    setWorking(true)
    setMessage(null)
    setRowError(null)
    const { error } = await call()
    setWorking(false)
    if (error) {
      const text = describeError(error)
      if (rowId === undefined) setMessage(text)
      else setRowError({ id: rowId, text })
      return false
    }
    setVersion((current) => current + 1)
    onChanged()
    return true
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    if (await act(() => supabase.rpc('create_semester', { p_name: newName }))) {
      setNewName('')
      setAdding(false)
    }
  }

  async function saveEdit(original: Semester) {
    if (!edit) return
    const lecture = parseSectionList(edit.lecture)
    const lab = parseSectionList(edit.lab)
    const online = parseSectionList(edit.online)
    if (lecture === null || lab === null || online === null) {
      setRowError({ id: original.id, text: 'Sections must be whole numbers separated by commas, like 1, 2, 3.' })
      return
    }
    // send only what changed (update_semester refuses a call that changes nothing)
    const same = (a: number[], b: number[] | null | undefined) => a.join(',') === (b ?? []).join(',')
    const changes: Record<string, unknown> = {}
    if (edit.name.trim() !== original.name) changes.p_name = edit.name
    if (!same(lecture, original.lecture_sections)) changes.p_lecture_sections = lecture
    if (!same(lab, original.lab_sections)) changes.p_lab_sections = lab
    if (!same(online, original.online_sections)) changes.p_online_sections = online
    if (Object.keys(changes).length === 0) {
      setEdit(null)
      return
    }
    if (await act(() => supabase.rpc('update_semester', { p_id: original.id, ...changes }), original.id)) setEdit(null)
  }

  async function remove(row: Semester) {
    const ok = await confirm({
      title: `Delete ${row.name}?`,
      message: 'This only works if the semester has no students.',
      confirmLabel: 'Delete',
    })
    if (!ok) return
    await act(
      () => supabase.rpc('delete_semester', { p_id: row.id }),
      row.id,
      (error) =>
        error.code === '23503'
          ? `"${row.name}" still has students. Delete or move them first.`
          : error.message,
    )
  }

  return (
    <section>
      <div className="settings-heading">
        <h3>Semesters</h3>
        <AddToggle
          open={adding}
          label="Add a semester"
          onToggle={() => {
            setAdding((open) => !open)
            setNewName('')
            setMessage(null)
          }}
        />
      </div>

      {adding && (
        <form className="settings-add settings-add-field" onSubmit={add}>
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="New semester name, e.g. Fall 2027"
            aria-label="New semester name"
            autoFocus
            required
          />
          <button className="btn btn-secondary btn-small" disabled={working}>Add</button>
        </form>
      )}

      {message && <p className="error" role="alert">{message}</p>}
      {loaded?.error && <p className="error" role="alert">Could not load semesters: {loaded.error}</p>}

      {loading ? (
        <p className="muted" role="status">Loading...</p>
      ) : loaded.rows.length === 0 ? (
        <p className="muted">No semesters yet.</p>
      ) : (
        <ul className="settings-list">
          {loaded.rows.map((row) => (
            <li key={row.id} className={edit?.id === row.id ? 'editing' : undefined}>
              {edit?.id === row.id ? (
                <>
                  <span key="edit-fields" className="semester-edit-fields">
                    <label className="semester-edit-name">
                      <span>Name</span>
                      <input
                        value={edit.name}
                        onChange={(event) => setEdit({ ...edit, name: event.target.value })}
                        aria-label={`Name for ${row.name}`}
                        autoFocus
                      />
                    </label>
                    <label>
                      <span>Lecture sections</span>
                      <input
                        value={edit.lecture}
                        onChange={(event) => setEdit({ ...edit, lecture: event.target.value })}
                        placeholder="e.g. 1, 2"
                      />
                    </label>
                    <label>
                      <span>Lab sections</span>
                      <input
                        value={edit.lab}
                        onChange={(event) => setEdit({ ...edit, lab: event.target.value })}
                        placeholder="e.g. 11, 12, 13"
                      />
                    </label>
                    <label>
                      <span>Online sections</span>
                      <input
                        value={edit.online}
                        onChange={(event) => setEdit({ ...edit, online: event.target.value })}
                        placeholder="e.g. 3"
                      />
                    </label>
                  </span>
                  <span key="edit-actions" className="settings-actions">
                    <button className="btn btn-small" disabled={working} onClick={() => saveEdit(row)}>Save</button>
                    <button className="btn btn-secondary btn-small" onClick={() => setEdit(null)}>Cancel</button>
                  </span>
                </>
              ) : (
                <>
                  <span key="view-info" className="semester-info">
                    <strong>{row.name}</strong>
                    <span className="semester-sections">
                      Lecture: {formatSectionList(row.lecture_sections)} · Lab: {formatSectionList(row.lab_sections)} · Online:{' '}
                      {formatSectionList(row.online_sections)}
                    </span>
                  </span>
                  <span key="view-actions" className="settings-actions">
                    <button
                      className="btn btn-secondary btn-small"
                      disabled={working}
                      onClick={() => {
                        setRowError(null)
                        setEdit({
                          id: row.id,
                          name: row.name,
                          lecture: (row.lecture_sections ?? []).join(', '),
                          lab: (row.lab_sections ?? []).join(', '),
                          online: (row.online_sections ?? []).join(', '),
                        })
                      }}
                    >
                      Edit
                    </button>
                    <button className="btn btn-danger btn-small" disabled={working} onClick={() => remove(row)}>Delete</button>
                  </span>
                </>
              )}
              {rowError?.id === row.id && <p className="error settings-row-error" role="alert">{rowError.text}</p>}
            </li>
          ))}
        </ul>
      )}
      {dialog}
    </section>
  )
}
