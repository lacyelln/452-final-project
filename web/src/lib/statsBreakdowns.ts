export interface StatsStudent {
  id: number
  net_id: string
  semester_id: number
  lecture_section: number
  lab_section: number | null
  online: boolean
}

export interface BreakdownItem {
  label: string
  studentCount: number
}

export interface SemesterBreakdowns {
  lecture: BreakdownItem[]
  lab: BreakdownItem[]
  attendance: BreakdownItem[]
}

export function buildStudentTimeline(
  entries: { date: string; student_id: number }[],
  students: Pick<StatsStudent, 'id' | 'net_id'>[],
): { date: string; count: number }[] {
  const netIds = new Map(students.map((student) => [student.id, student.net_id.trim().toLowerCase()]))
  const byDate = new Map<string, Set<string>>()
  for (const entry of entries) {
    const netId = netIds.get(entry.student_id)
    if (!netId) throw new Error('Could not identify the student for an AI entry.')
    let studentsOnDate = byDate.get(entry.date)
    if (!studentsOnDate) {
      studentsOnDate = new Set()
      byDate.set(entry.date, studentsOnDate)
    }
    studentsOnDate.add(netId)
  }
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, studentIds]) => ({ date, count: studentIds.size }))
}

export function buildBreakdowns(
  students: StatsStudent[],
  entries: { student_id: number }[],
): Map<number, SemesterBreakdowns> {
  const studentById = new Map(students.map((student) => [student.id, student]))
  const studentsWithEntries = new Set<number>()
  for (const entry of entries) {
    if (!studentById.has(entry.student_id)) throw new Error('Could not identify the student for an AI entry.')
    studentsWithEntries.add(entry.student_id)
  }

  const groups = new Map<number, {
    lecture: Map<number, number>
    lab: Map<number | null, number>
    online: number
    inPerson: number
  }>()
  for (const student of students) {
    let group = groups.get(student.semester_id)
    if (!group) {
      group = { lecture: new Map(), lab: new Map(), online: 0, inPerson: 0 }
      groups.set(student.semester_id, group)
    }
    const count = studentsWithEntries.has(student.id) ? 1 : 0
    group.lecture.set(student.lecture_section, (group.lecture.get(student.lecture_section) ?? 0) + count)
    group.lab.set(student.lab_section, (group.lab.get(student.lab_section) ?? 0) + count)
    if (student.online) group.online += count
    else group.inPerson += count
  }

  return new Map([...groups].map(([id, group]) => [id, {
    lecture: [...group.lecture].sort(([a, aCount], [b, bCount]) => bCount - aCount || a - b).map(([section, studentCount]) => ({
      label: `Lecture ${section}`, studentCount,
    })),
    lab: [...group.lab].sort(([a, aCount], [b, bCount]) =>
      bCount - aCount || (a === null ? 1 : b === null ? -1 : a - b),
    ).map(([section, studentCount]) => ({
      label: section === null ? 'No lab' : `Lab ${section}`, studentCount,
    })),
    attendance: [
      { label: 'Online', studentCount: group.online },
      { label: 'In person', studentCount: group.inPerson },
    ],
  }]))
}
