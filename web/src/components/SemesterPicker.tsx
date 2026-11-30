import type { Semester } from '../lib/semester'
import Dropdown from './Dropdown'

// "All semesters" plus each semester (newest first). Lives in the navbar.
export default function SemesterPicker({
  semesters,
  semesterId,
  onChange,
}: {
  semesters: Semester[]
  semesterId: number | null
  onChange: (id: number | null) => void
}) {
  const options = [{ label: 'All semesters' }, ...semesters.map((semester) => ({ label: semester.name }))]
  const selected = semesterId === null ? 0 : Math.max(0, semesters.findIndex((semester) => semester.id === semesterId) + 1)

  return (
    <div className="semester-picker">
      <span>Semester</span>
      <Dropdown
        label="Semester"
        options={options}
        value={selected}
        onChange={(index) => onChange(index === 0 ? null : semesters[index - 1].id)}
      />
    </div>
  )
}
