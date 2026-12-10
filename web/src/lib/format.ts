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

export function formatShortDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate)
  if (!match) return isoDate
  const [, year, month, day] = match
  return `${Number(month)}/${Number(day)}/${year.slice(-2)}`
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

// Today's date in the browser's own time zone as "2026-11-27" (the format a date input uses), so
// a record made late in the evening isn't dated tomorrow the way the database's UTC day would be.
export function localToday(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// "2026-12-09T22:15:00+00:00" -> "December 9th, 2026, 3:15 PM" in the browser's own time zone.
export function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return timestamp
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return `${formatDate(day)}, ${time}`
}

// "2026-12-09T22:15:00+00:00" -> "2026-12-09" for the browser's own time zone (the date a timestamp falls on for the viewer).
export function localDay(timestamp: string): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return timestamp.slice(0, 10)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
