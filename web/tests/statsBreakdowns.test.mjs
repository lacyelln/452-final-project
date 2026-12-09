import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { buildBreakdowns, buildStudentTimeline } from '../src/lib/statsBreakdowns.ts'

test('counts distinct students by date in chronological order across assignments and semesters', () => {
  const students = [
    { id: 1, net_id: 'student' }, { id: 2, net_id: 'other' },
    { id: 3, net_id: 'Student' },
  ]
  assert.deepEqual(buildStudentTimeline([
    { date: '2026-02-01', student_id: 1 }, { date: '2025-12-31', student_id: 2 },
    { date: '2026-02-01', student_id: 1 }, { date: '2026-01-15', student_id: 1 },
    { date: '2026-02-01', student_id: 2 }, { date: '2026-02-01', student_id: 3 },
  ], students), [
    { date: '2025-12-31', count: 1 },
    { date: '2026-01-15', count: 1 },
    { date: '2026-02-01', count: 2 },
  ])
  assert.deepEqual(buildStudentTimeline([], students), [])
  assert.throws(() => buildStudentTimeline([{ date: '2026-02-01', student_id: 99 }], students), /Could not identify/)
})

test('counts distinct students by semester, section and attendance, including zero counts', () => {
  const students = [
    { id: 1, semester_id: 1, lecture_section: 2, lab_section: 8, online: false },
    { id: 2, semester_id: 1, lecture_section: 2, lab_section: null, online: true },
    { id: 3, semester_id: 1, lecture_section: 10, lab_section: 9, online: true },
    { id: 4, semester_id: 2, lecture_section: 2, lab_section: 8, online: false },
  ]
  const result = buildBreakdowns(students, [
    { student_id: 1 }, { student_id: 1 }, { student_id: 2 }, { student_id: 4 },
  ])
  assert.deepEqual(result.get(1), {
    lecture: [{ label: 'Lecture 2', studentCount: 2 }, { label: 'Lecture 10', studentCount: 0 }],
    lab: [{ label: 'Lab 8', studentCount: 1 }, { label: 'No lab', studentCount: 1 }, { label: 'Lab 9', studentCount: 0 }],
    attendance: [{ label: 'Online', studentCount: 1 }, { label: 'In person', studentCount: 1 }],
  })

  assert.deepEqual(result.get(2).lecture, [{ label: 'Lecture 2', studentCount: 1 }])
})

test('orders lecture and lab sections by count, then section number', () => {
  const students = [
    { id: 1, semester_id: 1, lecture_section: 2, lab_section: 3, online: false },
    { id: 2, semester_id: 1, lecture_section: 10, lab_section: 11, online: false },
    { id: 3, semester_id: 1, lecture_section: 10, lab_section: 11, online: true },
    { id: 4, semester_id: 1, lecture_section: 3, lab_section: 2, online: true },
  ]
  const result = buildBreakdowns(students, students.map(({ id }) => ({ student_id: id }))).get(1)
  assert.deepEqual(result.lecture.map((item) => item.label), ['Lecture 10', 'Lecture 2', 'Lecture 3'])
  assert.deepEqual(result.lab.map((item) => item.label), ['Lab 11', 'Lab 2', 'Lab 3'])
})

test('rejects entries whose student cannot be found', () => {
  assert.throws(() => buildBreakdowns([], [{ student_id: 99 }]), /Could not identify the student/)
})

test('shows zero counts when students have no AI entries', () => {
  const result = buildBreakdowns([
    { id: 1, semester_id: 1, lecture_section: 3, lab_section: null, online: true },
  ], [])
  assert.deepEqual(result.get(1), {
    lecture: [{ label: 'Lecture 3', studentCount: 0 }],
    lab: [{ label: 'No lab', studentCount: 0 }],
    attendance: [{ label: 'Online', studentCount: 0 }, { label: 'In person', studentCount: 0 }],
  })
})
