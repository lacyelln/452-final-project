import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { readAll } from '../lib/readAll'
import type { Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import Dropdown from './Dropdown'
import EditStudent, { type StudentResult } from './EditStudent'
import PopupDialog from './PopupDialog'

// A popup form that adds one student to a semester through create_student.
function AddStudent({ semester, existing, onSaved, onClose }: {
  semester: Semester
  existing: StudentResult[] // the semester's current students, used when it lists no sections itself
  onSaved: () => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [netId, setNetId] = useState('')
  const [lecture, setLecture] = useState('')
  const [lab, setLab] = useState('')
  const [online, setOnline] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // A section is invalid when it isn't among the semester's listed sections. A semester that
  // lists none falls back to the sections its students already have (and with no students
  // either, there is nothing to check against).
  const lectureSections = semester.lecture_sections?.length ? semester.lecture_sections : [...new Set(existing.map((student) => student.lecture_section))]
  const labSections = semester.lab_sections?.length ? semester.lab_sections : [...new Set(existing.flatMap((student) => student.lab_section === null ? [] : [student.lab_section]))]
  const sectionWarning = (text: string, valid: number[] | null | undefined, kind: string) => {
    const number = Number(text.trim())
    if (!text.trim() || !Number.isSafeInteger(number) || !valid || valid.length === 0 || valid.includes(number)) return null
    return `${text.trim()} is not a ${kind} section in ${semester.name}. Valid ${kind} sections: ${[...valid].sort((a, b) => a - b).join(', ')}.`
  }
  const lectureWarning = sectionWarning(lecture, lectureSections, 'lecture')
  const labWarning = sectionWarning(lab, labSections, 'lab')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const lectureNumber = Number(lecture.trim())
    const labNumber = lab.trim() ? Number(lab.trim()) : null
    if (!name.trim() || !netId.trim()) return setError('Name and Net ID are required.')
    if (!Number.isSafeInteger(lectureNumber) || lectureNumber < 1 || (labNumber !== null && (!Number.isSafeInteger(labNumber) || labNumber < 1))) {
      return setError('Sections must be positive whole numbers.')
    }
    if (lectureWarning || labWarning) return setError('Fix the section numbers before adding.')
    setSaving(true)
    setError(null)
    const { error: saveError } = await supabase.rpc('create_student', {
      p_semester_id: semester.id,
      p_full_name: name.trim(),
      p_lecture_section: lectureNumber,
      p_net_id: netId.trim(),
      p_online: online,
      ...(labNumber !== null ? { p_lab_section: labNumber } : {}),
    })
    if (saveError) {
      setError(saveError.message)
      setSaving(false)
      return
    }
    onSaved()
  }

  return (
    <PopupDialog id="add-student" labelledBy="add-student-heading" className="action-card" onClose={() => { if (!saving) onClose() }}>
      <h4 id="add-student-heading">Add student</h4>
      <p>Adding a student to {semester.name}.</p>
      <form className="edit-student-form" onSubmit={(event) => void save(event)}>
        <label className="field"><span>Name</span><input type="text" value={name} onChange={(e) => setName(e.target.value)} required disabled={saving} /></label>
        <label className="field"><span>Net ID</span><input type="text" value={netId} onChange={(e) => setNetId(e.target.value)} required disabled={saving} /></label>
        <label className="field"><span>Lecture section</span><input type="text" inputMode="numeric" value={lecture} onChange={(e) => setLecture(e.target.value)} aria-invalid={lectureWarning !== null} required disabled={saving} />{lectureWarning && <small className="field-warning" role="alert">{lectureWarning}</small>}</label>
        <label className="field"><span>Lab section (optional)</span><input type="text" inputMode="numeric" value={lab} onChange={(e) => setLab(e.target.value)} aria-invalid={labWarning !== null} disabled={saving} />{labWarning && <small className="field-warning" role="alert">{labWarning}</small>}</label>
        <label className="action-resolved"><input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} disabled={saving} /> Online</label>
        {error && <p className="error" role="alert">Could not add: {error}</p>}
        <div className="action-card-buttons">
          <button type="button" className="btn btn-secondary btn-small" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-small" disabled={saving}>{saving ? 'Saving...' : 'Add student'}</button>
        </div>
      </form>
    </PopupDialog>
  )
}

// Settings tab: every student in a semester with their basic data, plus manual add and edit
// (read_students, create_student and update_student).
export default function StudentSettings({ semesters, semesterId, onChanged }: {
  semesters: Semester[]
  semesterId: number | null
  onChanged: () => void // students changed, so the home page list should reload
}) {
  const [chosen, setChosen] = useState<number | null>(semesterId ?? semesters[0]?.id ?? null)
  const [version, setVersion] = useState(0)
  const [loaded, setLoaded] = useState<{ key: string; rows: StudentResult[]; error: string | null } | null>(null)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<StudentResult | null>(null)
  const [adding, setAdding] = useState(false)
  const key = `${chosen}|${version}`

  useEffect(() => {
    if (chosen === null) return
    let cancelled = false
    readAll<StudentResult>((from, to) => supabase.rpc('read_students', { p_semester_id: chosen }).range(from, to)).then(
      (rows) => { if (!cancelled) setLoaded({ key, rows, error: null }) },
      (error: unknown) => { if (!cancelled) setLoaded({ key, rows: [], error: error instanceof Error ? error.message : 'Unable to load students.' }) },
    )
    return () => { cancelled = true }
  }, [chosen, key])

  const semesterName = semesters.find((semester) => semester.id === chosen)?.name ?? ''
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    const all = loaded?.key === key ? loaded.rows : []
    return [...(term ? all.filter((s) => s.full_name.toLowerCase().includes(term) || s.net_id.toLowerCase().includes(term)) : all)]
      .sort((a, b) => a.full_name.localeCompare(b.full_name))
  }, [loaded, key, search])

  function changed() {
    setVersion((v) => v + 1)
    onChanged()
  }

  if (chosen === null) return <p className="muted">Create a semester first.</p>
  const loading = loaded?.key !== key

  return (
    <div className="student-settings">
      <div className="student-settings-bar">
        <div className="field">
          <span>Semester</span>
          <Dropdown
            options={semesters.map((semester) => ({ label: semester.name }))}
            value={Math.max(0, semesters.findIndex((semester) => semester.id === chosen))}
            onChange={(index) => setChosen(semesters[index].id)}
            label="Semester"
          />
        </div>
        <label className="field">
          <span>Search</span>
          <input type="search" placeholder="Name or Net ID" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <button type="button" className="btn btn-small" onClick={() => setAdding(true)}>Add student</button>
      </div>
      {loaded?.key === key && loaded.error && <p className="error" role="alert">Could not load students: {loaded.error}</p>}
      {loading ? <p className="muted" role="status">Loading students...</p> : (
        <>
          <p className="muted">{rows.length} {rows.length === 1 ? 'student' : 'students'}</p>
          {rows.length > 0 && (
            <ul className="student-table">
              <li className="student-table-head" aria-hidden="true">
                <span>Name</span><span>Net ID</span><span>Lecture</span><span>Lab</span><span>Attendance</span><span />
              </li>
              {rows.map((student) => (
                <li key={student.id}>
                  <span className="student-table-name">{student.full_name}</span>
                  <span>{student.net_id}</span>
                  <span>{student.lecture_section}</span>
                  <span>{student.lab_section ?? '—'}</span>
                  <span>{student.online ? 'Online' : 'In person'}</span>
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => setEditing(student)}>Edit</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {editing && (
        <EditStudent
          student={editing}
          semesterName={semesterName}
          onSaved={() => { setEditing(null); changed() }}
          onClose={() => setEditing(null)}
        />
      )}
      {adding && (
        <AddStudent semester={semesters.find((semester) => semester.id === chosen)!} existing={loaded?.key === key ? loaded.rows : []} onSaved={() => { setAdding(false); changed() }} onClose={() => setAdding(false)} />
      )}
    </div>
  )
}
