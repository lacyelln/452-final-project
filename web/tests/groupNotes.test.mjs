import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { groupNotes } from '../src/lib/groupNotes.ts'

test('groups identical trimmed notes and counts entries', () => {
  assert.deepEqual(groupNotes([
    { notes: 'Same note' }, { notes: ' Same note ' }, { notes: 'Same note' },
    { notes: 'Another\nnote' }, { notes: 'Another\nnote' }, { notes: 'same note' },
    { notes: null }, { notes: '  ' },
  ]), [
    { note: 'Same note', count: 3 },
    { note: 'Another\nnote', count: 2 },
    { note: 'same note', count: 1 },
  ])
})

test('returns no groups when every note is blank', () => {
  assert.deepEqual(groupNotes([{ notes: null }, { notes: '\n ' }]), [])
})
