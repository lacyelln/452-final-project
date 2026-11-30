import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import AddToggle from './AddToggle'
import { useConfirm } from '../lib/useConfirm'

interface SemesterRow {
  id: number
  name: string
}

interface RpcError {
  message: string
  code?: string
}

// Add, rename and delete semesters through create_semester, update_semester and delete_semester
// (the list itself comes from read_semesters).
export default function SemesterSettings({ onChanged }: { onChanged: () => void }) {
  const [version, setVersion] = useState(0) // bump to reload the list
  const [loaded, setLoaded] = useState<{ version: number; rows: SemesterRow[]; error: string | null } | null>(null)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false) // is the add box open
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState<string | null>(null) // an error not tied to one semester (adding)
  const [rowError, setRowError] = useState<{ id: number; text: string } | null>(null) // shown inside that semester's card
  const { confirm, dialog } = useConfirm()

  useEffect(() => {
    let cancelled = false
    supabase.rpc('read_semesters').then(({ data, error }) => {
      if (!cancelled) setLoaded({ version, rows: (data ?? []) as SemesterRow[], error: error?.message ?? null })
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

  async function saveRename(id: number) {
    if (await act(() => supabase.rpc('update_semester', { p_id: id, p_name: editName }), id)) setEditingId(null)
  }

  async function remove(row: SemesterRow) {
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
            <li key={row.id}>
              {editingId === row.id ? (
                <>
                  <input
                    key="edit-input"
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    aria-label={`New name for ${row.name}`}
                    autoFocus
                  />
                  <span key="edit-actions" className="settings-actions">
                    <button className="btn btn-small" disabled={working} onClick={() => saveRename(row.id)}>Save</button>
                    <button className="btn btn-secondary btn-small" onClick={() => setEditingId(null)}>Cancel</button>
                  </span>
                </>
              ) : (
                <>
                  <strong key="view-name">{row.name}</strong>
                  <span key="view-actions" className="settings-actions">
                    <button
                      className="btn btn-secondary btn-small"
                      disabled={working}
                      onClick={() => {
                        setEditingId(row.id)
                        setEditName(row.name)
                      }}
                    >
                      Rename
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
