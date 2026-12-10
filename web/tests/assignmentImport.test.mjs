import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { parseAssignmentHeaders } from '../src/lib/assignmentImport.ts'

const headers = [
  'Student', 'ID', 'SIS Login ID', 'Section', 'Notes',
  'Start of Semester Syllabus Quiz (1466589)', 'Lab 0a - Course Introduction (1466597)',
  'Lab 1a - Intro to Bit (1466543)', 'Homework 3d - List Patterns (1466531)',
  'Mid Semester Syllabus Quiz (1466504)', 'Project 1 (1466591)', 'Project 1 - Review (1466595)',
  'Lecture 1a Quiz (1466621)', 'Unit 1 Progress Check (1466626)', 'Course Completion Survey (1466566)',
  'Practice Final (1466573)', 'Final Exam (1466572)', 'Final Exam Instructions (In Person) (1466700)', 'Final Exam Instructions (Online) (1466701)', 'Current Score', 'Final Grade',
]

test('keeps real assignments, strips ids and descriptions', () => {
  const result = parseAssignmentHeaders(headers.join(',') + '\n')
  assert.deepEqual(result.assignments, [
    'Homework 3d', 'Project 1', 'Unit 1 Progress Check', 'Final Exam',
  ])
})

test('skips labs, syllabus quizzes, lecture quizzes, the survey, the practice final, final exam instructions and review columns', () => {
  const { skipped } = parseAssignmentHeaders(headers.join(',') + '\n')
  assert.deepEqual(skipped.map((s) => s.name), [
    'Start of Semester Syllabus Quiz', 'Lab 0a - Course Introduction', 'Lab 1a - Intro to Bit',
    'Mid Semester Syllabus Quiz', 'Project 1 - Review', 'Lecture 1a Quiz', 'Course Completion Survey',
    'Practice Final', 'Final Exam Instructions (In Person)', 'Final Exam Instructions (Online)',
  ])
})

test('rejects a file that is not a gradebook export', () => {
  assert.equal(parseAssignmentHeaders('Name,Score\n').error, 'incompatible csv')
})
