import { supabase } from './supabase'

export interface HistoryEntry {
  id: number
  student_id: number
  assignment: string
  date: string
  notes: string | null
  submission_link: string
  entered_by: number
}

export interface HistoryAction {
  id: number
  student_id: number
  description: string
  date: string
}

export interface History {
  entries: HistoryEntry[]
  entryCount: number
  actions: HistoryAction[]
  actionCount: number
  semesterByStudent: Map<number, string>
  staffNames: Map<number, string> // staff id -> name, for "written by"
}

const HISTORY_LIMIT = 50

// A student's entries and actions across their semester rows (just the chosen semester when
// semesterId isn't null). Every query goes through an rpc: read_students, read_semesters,
// read_staff, read_entries, read_actions_for_student. Throws an Error with a readable message on failure.
export async function loadStudentHistory(netId: string, semesterId: number | null): Promise<History> {
  // This net ID's student row in each semester (just the chosen one when a semester is selected).
  const studentsResult = await supabase.rpc('read_students', {
    p_net_id: netId,
    ...(semesterId === null ? {} : { p_semester_id: semesterId }),
  })
  if (studentsResult.error) throw new Error(studentsResult.error.message)
  const students = (studentsResult.data ?? []) as { id: number; semester_id: number }[]
  if (students.length === 0) throw new Error('No student records found for this Net ID.')

  // Semester names, plus each of those rows' entries and actions.
  const [semesterResult, staffResult, entryResults, actionResults] = await Promise.all([
    supabase.rpc('read_semesters'),
    supabase.rpc('read_staff'), // everyone, including deactivated staff who wrote older entries
    Promise.all(students.map((student) => supabase.rpc('read_entries', { p_student_id: student.id }))),
    Promise.all(students.map((student) => supabase.rpc('read_actions_for_student', { p_student_id: student.id }))),
  ])

  if (semesterResult.error) throw new Error(semesterResult.error.message)
  if (staffResult.error) throw new Error(staffResult.error.message)
  for (const result of [...entryResults, ...actionResults]) {
    if (result.error) throw new Error(result.error.message)
  }

  const newestFirst = (a: { date: string; id: number }, b: { date: string; id: number }) =>
    b.date.localeCompare(a.date) || b.id - a.id
  const allEntries = entryResults.flatMap((result) => (result.data ?? []) as HistoryEntry[]).sort(newestFirst)
  const allActions = actionResults.flatMap((result) => (result.data ?? []) as HistoryAction[]).sort(newestFirst)

  const semesterNames = new Map(
    ((semesterResult.data ?? []) as { id: number; name: string }[]).map((semester) => [semester.id, semester.name]),
  )
  const semesterByStudent = new Map(students.map((student) => [
    student.id,
    semesterNames.get(student.semester_id) ?? `Semester #${student.semester_id}`,
  ]))

  const staffNames = new Map(
    ((staffResult.data ?? []) as { id: number; first_name: string; last_name: string }[]).map((staff) => [
      staff.id,
      `${staff.first_name} ${staff.last_name}`,
    ]),
  )

  return {
    entries: allEntries.slice(0, HISTORY_LIMIT),
    entryCount: allEntries.length,
    actions: allActions.slice(0, HISTORY_LIMIT),
    actionCount: allActions.length,
    semesterByStudent,
    staffNames,
  }
}
