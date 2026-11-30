import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { loadSavedSemester, saveSemester, type Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import Home from './Home'
import SemesterPicker from './SemesterPicker'
import Testing from './Testing'

// The Testing tab (a tool for trying the rpc functions) is hidden for now.
// Set this to true to bring the tab back.
const SHOW_TESTING = false

type Tab = 'home' | 'testing'

// Everything a signed-in staff member sees. Only rendered when there is a session.
export default function Authenticated() {
  const { session, signOut } = useAuth()
  const [tab, setTab] = useState<Tab>('home')
  const [semesters, setSemesters] = useState<Semester[] | null>(null) // null until loaded
  const [semesterId, setSemesterId] = useState<number | null>(loadSavedSemester) // null = All semesters
  const [semesterError, setSemesterError] = useState<string | null>(null)

  // Load the semesters once, and drop the remembered choice if that semester no longer exists.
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
  }, [])

  function chooseSemester(id: number | null) {
    setSemesterId(id)
    saveSemester(id)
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
            <button className="btn btn-secondary btn-small" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </header>

      <main className="app-main">
        {SHOW_TESTING && (
          <nav className="tabs" aria-label="Main navigation">
            <button className={tab === 'home' ? 'tab active' : 'tab'} onClick={() => setTab('home')}>Home</button>
            <button className={tab === 'testing' ? 'tab active' : 'tab'} onClick={() => setTab('testing')}>Testing</button>
          </nav>
        )}

        <section className="app-panel">
          {semesterError && <p className="error">{semesterError}</p>}
          {SHOW_TESTING && tab === 'testing' ? (
            <Testing />
          ) : semesters === null ? (
            <p className="muted" role="status">Loading...</p>
          ) : (
            <Home semesters={semesters} semesterId={semesterId} />
          )}
        </section>
      </main>
    </>
  )
}
