import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { formatAssignment, normalizeHomework } from '../src/lib/assignment.ts'

test('formats assignment categories and requires a positive whole number except for the final exam', () => {
  for (const type of ['Homework', 'Lab', 'Project', 'Midterm']) {
    assert.equal(formatAssignment(type, '002'), `${type} 2`)
    for (const number of ['', '0', '-1', '1.5', 'abc']) {
      assert.equal(formatAssignment(type, number), null)
    }
  }
  assert.equal(formatAssignment('Final Exam', ''), 'Final Exam')
  assert.equal(formatAssignment('', '1'), null)
})

test('groups numbered HW and Homework names without changing unrelated assignments', () => {
  for (const name of ['HW 1', 'hw1', ' HOMEWORK 001 ', 'homework 1']) {
    assert.equal(normalizeHomework(name), 'Homework 1')
  }
  for (const name of ['HW 1 Part 2', 'Project 1', 'Homework', 'HW 1.5']) {
    assert.equal(normalizeHomework(name), name)
  }
})
