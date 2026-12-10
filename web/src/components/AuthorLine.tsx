import { formatDate } from '../lib/format'

// "Written by: Jane" for a record nobody has edited; "Last updated by: Joe on December 9th, 2026"
// once somebody has. (The original author stays recorded and is visible in View history.)
export default function AuthorLine({ writtenBy, updatedBy, updatedAt }: {
  writtenBy: string
  updatedBy: string | null // null when it has never been edited
  updatedAt: string | null
}) {
  if (updatedBy === null || updatedAt === null) return <span>Written by: {writtenBy}</span>
  return <span>Last updated by: {updatedBy} on {formatDate(updatedAt.slice(0, 10))}</span>
}
