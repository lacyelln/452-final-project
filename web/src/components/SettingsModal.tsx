import { useEffect, useRef, useState } from 'react'
import SemesterSettings from './SemesterSettings'
import StaffSettings from './StaffSettings'

type SettingsTab = 'semesters' | 'staff' | 'import'

// The settings popup: manage semesters and staff, and (not built yet) import from Canvas.
// Closes with the × button, the Escape key, or a click on the dark area outside it.
export default function SettingsModal({
  onClose,
  onSemestersChanged,
}: {
  onClose: () => void
  onSemestersChanged: () => void // the semester list changed, so the navbar picker should reload
}) {
  const [tab, setTab] = useState<SettingsTab>('semesters')
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    dialogRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden' // the page behind doesn't scroll while the popup is open
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [])

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" tabIndex={-1} ref={dialogRef}>
        <header className="modal-header">
          <h2 id="settings-title">Settings</h2>
          <button type="button" className="modal-close" aria-label="Close settings" onClick={onClose}>×</button>
        </header>

        <nav className="settings-tabs" aria-label="Settings sections">
          <button className={tab === 'semesters' ? 'tab active' : 'tab'} onClick={() => setTab('semesters')}>Semesters</button>
          <button className={tab === 'staff' ? 'tab active' : 'tab'} onClick={() => setTab('staff')}>Staff</button>
          <button className={tab === 'import' ? 'tab active' : 'tab'} onClick={() => setTab('import')}>Import</button>
        </nav>

        <div className="modal-body settings">
          {tab === 'semesters' && <SemesterSettings onChanged={onSemestersChanged} />}
          {tab === 'staff' && <StaffSettings />}
          {tab === 'import' && (
            <section>
              <h3>Import from Canvas <span className="badge">Not implemented</span></h3>
              <p className="muted">
                Importing a class roster from Canvas isn't built yet. For now, students are added one at a time.
              </p>
              <button type="button" className="btn" disabled>Import roster from Canvas</button>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
