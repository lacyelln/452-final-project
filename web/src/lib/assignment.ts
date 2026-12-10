export const ASSIGNMENT_TYPES = ['Homework', 'Lab', 'Project', 'Midterm', 'Final Exam'] as const
export type AssignmentType = typeof ASSIGNMENT_TYPES[number]

export function formatAssignment(type: AssignmentType | '', number: string): string | null {
  if (!type) return null
  if (type === 'Final Exam') return type
  if (!/^[0-9]+$/.test(number) || !/[1-9]/.test(number)) return null
  return `${type} ${number.replace(/^0+/, '')}`
}

export function normalizeHomework(name: string): string {
  const match = name.trim().match(/^(?:hw|homework)\s*0*([0-9]+)$/i)
  return match ? `Homework ${match[1]}` : name
}
