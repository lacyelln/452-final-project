import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { assignmentKey, normalizeHomework } from '../src/lib/assignment.ts'

test('assignmentKey ignores case and spacing and treats HW 01 as Homework 1', () => {
  assert.equal(assignmentKey('  Lab 1a '), 'lab 1a')
  assert.equal(assignmentKey('HW 01'), assignmentKey('homework 1'))
  assert.notEqual(assignmentKey('Homework 1a'), assignmentKey('Homework 1'))
})

test('groups numbered HW and Homework names without changing unrelated assignments', () => {
  for (const name of ['HW 1', 'hw1', ' HOMEWORK 001 ', 'homework 1']) {
    assert.equal(normalizeHomework(name), 'Homework 1')
  }
  for (const name of ['HW 1 Part 2', 'Project 1', 'Homework', 'HW 1.5']) {
    assert.equal(normalizeHomework(name), name)
  }
})
