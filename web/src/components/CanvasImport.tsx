import { useState } from 'react'
import ImportAssignments from './ImportAssignments'
import ImportSettings from './ImportSettings'

type ImportKind = 'students' | 'assignments'

// Settings > Import from Canvas: one tab with a switch between importing the class roster
// (students) and the list of assignments. Both read the same Canvas gradebook export.
export default function CanvasImport({ onStudentsImported }: { onStudentsImported: () => void }) {
  const [kind, setKind] = useState<ImportKind>('students')

  return (
    <div>
      <div className="view-toggle import-toggle" role="group" aria-label="What to import">
        <button type="button" className={kind === 'students' ? 'active' : undefined} aria-pressed={kind === 'students'} onClick={() => setKind('students')}>
          Import students
        </button>
        <button type="button" className={kind === 'assignments' ? 'active' : undefined} aria-pressed={kind === 'assignments'} onClick={() => setKind('assignments')}>
          Import assignments
        </button>
      </div>
      {kind === 'students' ? <ImportSettings onImported={onStudentsImported} /> : <ImportAssignments />}
    </div>
  )
}
