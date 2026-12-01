// Reading the CSV that Canvas produces from Gradebook -> Export -> Export Entire Gradebook, and
// turning its student rows into students for one semester. Pure functions (no network, no React).
//
// Only the first four columns matter: Student, ID, SIS Login ID, Section. Row 1 is the header,
// row 2 is Canvas's "Points Possible" row (ignored), and students start on row 3.

export interface CanvasRow {
  line: number // the row's line number in the file, for messages (the header is line 1)
  student: string // "Last, First Middle"
  login: string // SIS Login ID, e.g. "jdoe" or "jdoe@byu.edu"
  section: string // e.g. "C S 110-020: How to Program" or two of those joined with " and "
}

export interface SectionLists {
  lecture: number[]
  lab: number[]
  online: number[]
}

export interface NewStudent {
  full_name: string
  net_id: string
  lecture_section: number
  lab_section: number | null
  online: boolean
}

// A student already in the semester (what the database holds now).
export interface ExistingStudent {
  lecture_section: number
  lab_section: number | null
  online: boolean
}

// A student the import will write: new to the semester, or an existing one whose sections changed.
export interface ImportStudent extends NewStudent {
  line: number
  status: 'new' | 'update'
  changes: string[] // for an update, what changes, e.g. "Lab 18 → 19"
}

export interface Skipped {
  line: number
  label: string // who the row was, as best we could tell
  reason: string
}

// --- CSV text -> table of cells ------------------------------------------------------------
// Handles quoted cells (which may contain commas, quotes written as "", and line breaks).
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += c
      }
    } else if (c === '"') {
      quoted = true
    } else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += c
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

// --- the Canvas file ---------------------------------------------------------------------------
const EXPECTED_HEADERS = ['Student', 'ID', 'SIS Login ID', 'Section']

// The student rows of a Canvas gradebook export, or { error: 'incompatible csv' } if the first
// four column headers aren't Student, ID, SIS Login ID, Section.
export function parseCanvasGradebook(text: string): { rows: CanvasRow[] } | { error: string } {
  const table = parseCsv(text.replace(/^﻿/, '')) // some exports start with a byte-order mark
  const header = (table[0] ?? []).slice(0, 4).map((cell) => cell.trim())
  if (header.length < 4 || EXPECTED_HEADERS.some((expected, i) => header[i] !== expected)) {
    return { error: 'incompatible csv' }
  }

  const rows: CanvasRow[] = []
  for (let i = 2; i < table.length; i++) { // index 1 is the "Points Possible" row; students start at index 2
    const cells = table[i]
    if (cells.every((cell) => cell.trim() === '')) continue // a blank line
    rows.push({ line: i + 1, student: cells[0] ?? '', login: cells[2] ?? '', section: cells[3] ?? '' })
  }
  return { rows }
}

// --- one row's pieces -----------------------------------------------------------------------------
// "Last, First Middle" -> "First Middle Last". A name with no comma is kept as it is.
export function convertName(raw: string): string {
  const name = raw.trim()
  const comma = name.indexOf(',')
  const reordered =
    comma === -1 ? name : [name.slice(comma + 1).trim(), name.slice(0, comma).trim()].filter(Boolean).join(' ')
  return reordered.replace(/\s+/g, ' ')
}

// "JDoe@byu.edu" and "jdoe" both become "jdoe".
export function normalizeNetId(raw: string): string {
  const login = raw.trim().toLowerCase()
  return login.endsWith('@byu.edu') ? login.slice(0, -'@byu.edu'.length) : login
}

// "C S 110-020: How to Program" -> [20]
// "C S 110-018: How to Program and C S 110-020: How to Program" -> [18, 20]
// (matches the "-018:" part of each, so an "and" inside a course title can't confuse it)
export function extractSections(text: string): number[] {
  return [...text.matchAll(/-\s*(\d+)\s*:/g)].map((match) => Number(match[1]))
}

const pad = (section: number) => String(section).padStart(3, '0')

const yesNo = (online: boolean) => (online ? 'Yes' : 'No')

// --- rows -> students for a semester ---------------------------------------------------------------
// Every row ends up as one of: a new student, an update to an existing student whose lecture, lab
// or online value changed, a student who is already up to date (just counted), or a skipped row with
// the reason. A row is skipped when it has no name, login or section, has a section the semester
// doesn't list, lacks a lecture section (the database requires one), has more than one lecture or
// lab section, or repeats a net ID from earlier in the file.
export function resolveRows(
  rows: CanvasRow[],
  sections: SectionLists,
  existing: ReadonlyMap<string, ExistingStudent>,
): { students: ImportStudent[]; unchanged: number; skipped: Skipped[] } {
  const students: ImportStudent[] = []
  const skipped: Skipped[] = []
  const seen = new Set<string>()
  let unchanged = 0

  for (const row of rows) {
    const fullName = convertName(row.student)
    const netId = normalizeNetId(row.login)
    const label = fullName || row.login.trim() || '(blank row)'
    const skip = (reason: string) => skipped.push({ line: row.line, label, reason })

    if (!fullName) { skip('No student name'); continue }
    if (!netId) { skip('No SIS Login ID'); continue }
    if (netId.includes('@')) { skip(`Login "${row.login.trim()}" isn't a byu.edu address`); continue }

    const found = extractSections(row.section)
    if (found.length === 0) { skip('No section'); continue }

    const unknown = found.filter((n) => !sections.lecture.includes(n) && !sections.lab.includes(n))
    if (unknown.length > 0) {
      skip(`Section ${unknown.map(pad).join(', ')} isn't a lecture or lab section set for this semester`)
      continue
    }
    const lecture = found.filter((n) => sections.lecture.includes(n))
    const lab = found.filter((n) => sections.lab.includes(n))
    if (lecture.length === 0) { skip('No lecture section'); continue }
    if (lecture.length > 1) { skip('More than one lecture section'); continue }
    if (lab.length > 1) { skip('More than one lab section'); continue }

    if (seen.has(netId)) { skip('Net ID appears more than once in the file'); continue }
    seen.add(netId)

    const student: NewStudent = {
      full_name: fullName,
      net_id: netId,
      lecture_section: lecture[0],
      lab_section: lab[0] ?? null,
      online: found.some((n) => sections.online.includes(n)),
    }

    const current = existing.get(netId)
    if (!current) {
      students.push({ ...student, line: row.line, status: 'new', changes: [] })
      continue
    }

    // already in the semester: only the section fields are brought up to date (the name is left alone)
    const changes: string[] = []
    if (current.lecture_section !== student.lecture_section) {
      changes.push(`Lecture ${current.lecture_section} → ${student.lecture_section}`)
    }
    if (current.lab_section !== student.lab_section) {
      changes.push(`Lab ${current.lab_section ?? 'none'} → ${student.lab_section ?? 'none'}`)
    }
    if (current.online !== student.online) {
      changes.push(`Online ${yesNo(current.online)} → ${yesNo(student.online)}`)
    }
    if (changes.length === 0) unchanged++
    else students.push({ ...student, line: row.line, status: 'update', changes })
  }
  return { students, unchanged, skipped }
}
