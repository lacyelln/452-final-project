// "Written by: Jane" for a record nobody has edited; "Last updated by: Joe" once somebody has
// (the date of that update is shown as the card's date, and the original author is in View history).
export default function AuthorLine({ writtenBy, updatedBy, updatedAt }: {
  writtenBy: string
  updatedBy: string | null // null when it has never been edited
  updatedAt: string | null
}) {
  if (updatedBy === null || updatedAt === null) return <span>Written by: {writtenBy}</span>
  return <span>Last updated by: {updatedBy}</span>
}
