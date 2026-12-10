// "Homework 1" and "HW 01" are the same assignment. Matches assignment_key() in schema.sql.
export function assignmentKey(name: string): string {
  return name.trim().toLowerCase().replace(/^(hw|homework)\s*0*([0-9]+)$/, 'homework $2')
}

export function normalizeHomework(name: string): string {
  const match = name.trim().match(/^(?:hw|homework)\s*0*([0-9]+)$/i)
  return match ? `Homework ${match[1]}` : name
}
