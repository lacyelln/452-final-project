export function groupNotes(entries: { notes: string | null }[]): { note: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    const note = entry.notes?.trim()
    if (note) counts.set(note, (counts.get(note) ?? 0) + 1)
  }
  return [...counts].map(([note, count]) => ({ note, count }))
}
