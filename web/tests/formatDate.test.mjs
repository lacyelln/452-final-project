import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { formatShortDate } from '../src/lib/format.ts'

test('formats ISO dates numerically without a time-zone shift', () => {
  assert.equal(formatShortDate('2026-08-22'), '8/22/26')
  assert.equal(formatShortDate('2026-01-03'), '1/3/26')
  assert.equal(formatShortDate('invalid'), 'invalid')
})
