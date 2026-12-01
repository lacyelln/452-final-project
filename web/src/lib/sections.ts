// "1, 12, 14" -> [1, 12, 14]; blank -> []; anything that isn't whole numbers above zero -> null.
export function parseSectionList(text: string): number[] | null {
  const trimmed = text.trim()
  if (trimmed === '') return []
  const numbers = trimmed.split(',').map((part) => Number(part.trim()))
  return numbers.every((n) => Number.isInteger(n) && n > 0) ? numbers : null
}

// [1, 12, 14] -> "1, 12, 14"; empty or missing -> "none".
export function formatSectionList(list: number[] | null | undefined): string {
  return list && list.length > 0 ? list.join(', ') : 'none'
}
