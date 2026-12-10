import { parseCsv } from './canvasImport.ts'

export interface SkippedAssignment {
  name: string
  reason: string
}

// Which columns of a Canvas gradebook export are assignments we track, and what to call them.
//   - Only columns that end in a Canvas id in parentheses count, like "Lab 1a - Intro to Bit (1466543)".
//     That leaves out the student columns and Canvas's own total/grade columns.
//   - The id is dropped, and so is the description after " - ": "Lab 1a - Intro to Bit" -> "Lab 1a".
//   - Labs, the syllabus quizzes, lecture quizzes, the course completion survey, the practice final
//     and the final exam instructions (in person and online) are skipped.
//   - "Project 1 - Review" would shorten to "Project 1" again, so review columns are skipped.
const HEADER_ID = /\s*\(\d+\)\s*$/
const EXPECTED_HEADERS = ['Student', 'ID', 'SIS Login ID', 'Section']

const EXCLUDED: { test: RegExp; reason: string }[] = [
  { test: /^lab\b/i, reason: 'Lab' },
  { test: /syllabus quiz/i, reason: 'Syllabus quiz' },
  { test: /final exam.*instructions?|instructions?.*final exam/i, reason: 'Final exam instructions' },
  { test: /^lecture\b.*\bquiz$/i, reason: 'Lecture quiz' },
  { test: /course completion/i, reason: 'Course completion survey' },
  { test: /practice final/i, reason: 'Practice final' },
]

export function parseAssignmentHeaders(text: string): { assignments: string[]; skipped: SkippedAssignment[] } | { error: string } {
  const table = parseCsv(text.replace(/^﻿/, '')) // some exports start with a byte-order mark
  const header = (table[0] ?? []).map((cell) => cell.trim())
  if (header.length < 4 || EXPECTED_HEADERS.some((expected, i) => header[i] !== expected)) {
    return { error: 'incompatible csv' }
  }

  const assignments: string[] = []
  const seen = new Set<string>()
  const skipped: SkippedAssignment[] = []
  for (const column of header.slice(4)) {
    if (!HEADER_ID.test(column)) continue // not an assignment column
    const full = column.replace(HEADER_ID, '').trim()
    const excluded = EXCLUDED.find((rule) => rule.test.test(full))
    if (excluded) {
      skipped.push({ name: full, reason: excluded.reason })
      continue
    }
    const dash = full.indexOf(' - ')
    const name = dash === -1 ? full : full.slice(0, dash).trim()
    const description = dash === -1 ? '' : full.slice(dash + 3).trim()
    if (/^review$/i.test(description)) {
      skipped.push({ name: full, reason: 'Review column' })
      continue
    }
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    assignments.push(name)
  }
  return { assignments, skipped }
}
