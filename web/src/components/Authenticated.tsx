import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { loadSavedSemester, saveSemester, type Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import Home from './Home'
import SemesterPicker from './SemesterPicker'
import SettingsModal from './SettingsModal'
import Stats from './Stats'
import Testing from './Testing'

// The Testing tab (a tool for trying the rpc functions) is hidden for now.
// Set this to true to bring the tab back.
const SHOW_TESTING = false

type Tab = 'home' | 'stats' | 'ta-stats' | 'testing'

// Everything a signed-in staff member sees. Only rendered when there is a session.
export default function Authenticated() {
  const { session, signOut } = useAuth()
  const [tab, setTab] = useState<Tab>('home')
  const [pageVersion, setPageVersion] = useState(0)
  const [semesters, setSemesters] = useState<Semester[] | null>(null) // null until loaded
  const [semesterId, setSemesterId] = useState<number | null>(loadSavedSemester) // null = All semesters
  const [semesterError, setSemesterError] = useState<string | null>(null)
  const [semesterVersion, setSemesterVersion] = useState(0) // bump to reload the semester list
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [studentsVersion, setStudentsVersion] = useState(0) // bump when students were added, to reload the list

  // Load the semesters (again whenever settings changes them), and drop the remembered choice
  // if that semester no longer exists.
  useEffect(() => {
    let cancelled = false
    supabase.rpc('read_semesters').then(({ data, error }) => {
      if (cancelled) return
      const list = (data ?? []) as Semester[]
      const saved = loadSavedSemester()
      const chosen = saved !== null && list.some((semester) => semester.id === saved) ? saved : null
      if (saved !== null && chosen === null && !error) saveSemester(null)
      setSemesters(list)
      setSemesterId(chosen)
      setSemesterError(error ? `Could not load semesters: ${error.message}` : null)
    })
    return () => {
      cancelled = true
    }
  }, [semesterVersion])

  function chooseSemester(id: number | null) {
    setSemesterId(id)
    saveSemester(id)
  }

  function navigateTo(page: Tab) {
    setTab(page)
    setPageVersion((version) => version + 1)
  }

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <div className="site-left">
            <div className="site-brand">
              <h1>AI Use Tracker</h1>
              <p>CS 110 TA tools</p>
            </div>
            {semesters !== null && (
              <SemesterPicker semesters={semesters} semesterId={semesterId} onChange={chooseSemester} />
            )}
          </div>
          <div className="site-account">
            <span>Signed in as <strong>{session?.user.email}</strong></span>
            <button type="button" className="icon-button" aria-label="Settings" title="Settings" onClick={() => setSettingsOpen(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
            <button className="btn btn-secondary btn-small" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </header>

      <nav className="site-navigation" aria-label="Main navigation">
        <button type="button" aria-current={tab === 'home' ? 'page' : undefined} onClick={() => navigateTo('home')}>Home</button>
        <button type="button" aria-current={tab === 'stats' ? 'page' : undefined} onClick={() => navigateTo('stats')}>Stats</button>
        <button type="button" aria-current={tab === 'ta-stats' ? 'page' : undefined} onClick={() => navigateTo('ta-stats')}>TA Stats</button>
        {SHOW_TESTING && (
          <button type="button" aria-current={tab === 'testing' ? 'page' : undefined} onClick={() => setTab('testing')}>Testing</button>
        )}
      </nav>

      <main className="app-main">
        <section className="app-panel" key={pageVersion}>
          {semesterError && <p className="error">{semesterError}</p>}
          {SHOW_TESTING && tab === 'testing' ? (
            <Testing />
          ) : semesters === null ? (
            <p className="muted" role="status">Loading...</p>
          ) : tab === 'stats' ? (
            <Stats key={semesterId ?? 'all'} semesters={semesters} semesterId={semesterId} />
          ) : tab === 'ta-stats' ? (
            <div className="draft-page">
              <header>
                <h2>TA Stats</h2>
                <p className="muted">Semester: {semesters.find((semester) => semester.id === semesterId)?.name ?? 'All semesters'}</p>
              </header>
              <p className="notice">Draft preview only. TA statistics are not calculated yet.</p>
            </div>
          ) : (
            <Home semesters={semesters} semesterId={semesterId} refreshKey={studentsVersion} />
          )}
        </section>
      </main>

      {settingsOpen && (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          onSemestersChanged={() => setSemesterVersion((version) => version + 1)}
          onStudentsImported={() => setStudentsVersion((version) => version + 1)}
        />
      )}
    </>
  )
}
