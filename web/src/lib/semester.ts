export interface Semester {
  id: number
  name: string
  // which section numbers exist this semester (null/missing until the database has these columns)
  lecture_sections?: number[] | null
  lab_sections?: number[] | null
  online_sections?: number[] | null
}

// The chosen semester is remembered in this browser (null = "All semesters").
const SEMESTER_KEY = 'ai-tracker.semester'

export function loadSavedSemester(): number | null {
  try {
    const saved = Number(window.localStorage.getItem(SEMESTER_KEY))
    return Number.isInteger(saved) && saved > 0 ? saved : null
  } catch {
    return null // storage can be unavailable (private window, blocked site data)
  }
}

export function saveSemester(id: number | null) {
  try {
    if (id === null) window.localStorage.removeItem(SEMESTER_KEY)
    else window.localStorage.setItem(SEMESTER_KEY, String(id))
  } catch {
    // not remembering the choice is fine
  }
}
