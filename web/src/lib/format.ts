const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function ordinal(day: number): string {
  if (day % 100 >= 11 && day % 100 <= 13) return `${day}th`
  switch (day % 10) {
    case 1: return `${day}st`
    case 2: return `${day}nd`
    case 3: return `${day}rd`
    default: return `${day}th`
  }
}

// "2026-11-27" -> "November 27th, 2026". Reads the parts directly so no time zone can shift the day.
export function formatDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate)
  if (!match) return isoDate
  const [, year, month, day] = match
  return `${MONTHS[Number(month) - 1]} ${ordinal(Number(day))}, ${year}`
}

// A submission link as a safe, openable web address, or null if it isn't one. Only http(s)
// links with a real host are allowed (so "n/a" or a javascript: link never becomes a clickable link);
// a link missing its "https://" is accepted.
export function externalUrl(link: string): string | null {
  const trimmed = link.trim()
  if (!trimmed) return null
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(candidate)
    const isWeb = url.protocol === 'http:' || url.protocol === 'https:'
    return isWeb && url.hostname.includes('.') ? url.href : null
  } catch {
    return null
  }
}
