import { useEffect, useState } from 'react'
import { readAll } from '../lib/readAll'
import type { Semester } from '../lib/semester'
import { supabase } from '../lib/supabase'
import AssignmentEntries from './AssignmentEntries'

interface ChartEntry {
  assignment: string
  student_id: number
  resolved: boolean
}

interface AssignmentStat {
  assignment: string
  studentCount: number
}

interface StatsData {
  assignments: string[]
  charts: Map<number, AssignmentStat[]>
  totalEntries: number
  totalResolves: number
  totalActions: number | null // null when the actions couldn't be loaded
}

async function loadActionCount(semesterId: number | null): Promise<number | null> {
  try {
    const actions = await readAll<{ id: number }>((from, to) =>
      supabase.rpc('read_actions', semesterId === null ? {} : { p_semester_id: semesterId })
        .select('id')
        .range(from, to),
    )
    return actions.length
  } catch {
    return null
  }
}

async function loadStats(semesterId: number | null): Promise<StatsData> {
  const [entries, totalActions] = await Promise.all([
    readAll<ChartEntry>((from, to) =>
      supabase.rpc('read_entries', semesterId === null ? {} : { p_semester_id: semesterId })
        .select('assignment, student_id, resolved')
        .range(from, to),
    ),
    loadActionCount(semesterId),
  ])

  const studentSemesters = new Map<number, number>()
  if (semesterId === null && entries.length > 0) {
    const ids = [...new Set(entries.map((entry) => entry.student_id))]
    const students = await readAll<{ id: number; semester_id: number }>((from, to) =>
      supabase.rpc('read_students', { p_ids: ids }).select('id, semester_id').range(from, to),
    )
    for (const student of students) studentSemesters.set(student.id, student.semester_id)
  }

  const groups = new Map<number, Map<string, Set<number>>>()
  for (const entry of entries) {
    const entrySemester = semesterId ?? studentSemesters.get(entry.student_id)
    if (entrySemester === undefined) throw new Error('Could not identify the semester for an AI entry.')
    let assignments = groups.get(entrySemester)
    if (!assignments) {
      assignments = new Map()
      groups.set(entrySemester, assignments)
    }
    let students = assignments.get(entry.assignment)
    if (!students) {
      students = new Set()
      assignments.set(entry.assignment, students)
    }
    students.add(entry.student_id)
  }

  const charts = new Map<number, AssignmentStat[]>()
  for (const [id, assignments] of groups) {
    charts.set(id, [...assignments].map(([assignment, students]) => ({
      assignment,
      studentCount: students.size,
    })).sort((a, b) => a.studentCount - b.studentCount || a.assignment.localeCompare(b.assignment)))
  }
  return {
    assignments: [...new Set(entries.map((entry) => entry.assignment))].sort((a, b) => a.localeCompare(b)),
    charts,
    totalEntries: entries.length,
    totalResolves: entries.filter((entry) => entry.resolved).length,
    totalActions,
  }
}

function SemesterChart({ name, assignments }: { name: string; assignments: AssignmentStat[] }) {
  const maxCount = assignments.reduce((max, item) => Math.max(max, item.studentCount), 0)
  const highest = assignments.filter((item) => item.studentCount === maxCount)

  return (
    <section className="semester-chart">
      <h4>{name}</h4>
      {assignments.length === 0 ? (
        <p className="muted">No AI entries recorded for this semester.</p>
      ) : (
        <>
          <div className="chart-highest">
            <strong>{highest.map((item) => item.assignment || '(Untitled assignment)').join(', ')}: {maxCount} {maxCount === 1 ? 'student' : 'students'}</strong>
            <span>Highest AI Usage{highest.length > 1 ? ' (tie)' : ''}</span>
          </div>
          <div className="chart-scroll" tabIndex={0} role="region" aria-label={`${name} AI usage bar chart`}>
            <ol className="chart-bars">
              {assignments.map((item) => (
                <li key={item.assignment}>
                  <div className="chart-plot">
                    <div className="chart-bar" style={{ height: `${item.studentCount / maxCount * 100}%` }}>
                      <span>{item.studentCount} {item.studentCount === 1 ? 'student' : 'students'}</span>
                    </div>
                  </div>
                  <strong>{item.assignment || '(Untitled assignment)'}</strong>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}
    </section>
  )
}

export default function Stats({ semesters, semesterId }: { semesters: Semester[]; semesterId: number | null }) {
  const [data, setData] = useState<StatsData | null>(null)
  const [selectedIndex, setSelectedIndex] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadStats(semesterId).then(
      (result) => { if (!cancelled) setData(result) },
      (loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Unable to load assignments.')
      },
    )
    return () => { cancelled = true }
  }, [semesterId, retryKey])

  const assignment = selectedIndex !== '' ? data?.assignments[Number(selectedIndex)] : undefined
  const semesterName = semesters.find((semester) => semester.id === semesterId)?.name ?? 'All semesters'
  const semesterIds = semesterId === null
    ? [...semesters.map((semester) => semester.id), ...[...(data?.charts.keys() ?? [])].filter((id) => !semesters.some((semester) => semester.id === id))]
    : [semesterId]

  return (
    <div className="stats-page">
      <header>
        <h2>Stats</h2>
        <p className="muted">Semester: {semesterName}</p>
      </header>
      {error ? (
        <div className="stats-error">
          <p className="error" role="alert">Could not load chart and assignments: {error}</p>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => {
            setError(null)
            setRetryKey((key) => key + 1)
          }}>Try again</button>
        </div>
      ) : data === null ? (
        <p className="muted" role="status">Loading assignments...</p>
      ) : data.assignments.length === 0 ? (
        <p className="muted">No assignments with AI entries in {semesterId === null ? 'any semester' : 'this semester'}.</p>
      ) : (
        <>
          <div className="stats-totals" aria-label="Totals">
            <div className="student-stat">
              <strong>{data.totalEntries}</strong>
              <span>Total AI Entries</span>
            </div>
            <div className="student-stat">
              <strong>{data.totalActions ?? '—'}</strong>
              <span>Total Actions Taken</span>
            </div>
            <div className="student-stat">
              <strong>{data.totalResolves}</strong>
              <span>Total Resolves</span>
            </div>
          </div>
          <section className="stats-chart" aria-labelledby="stats-chart-heading">
            <h3 id="stats-chart-heading">AI usage by assignment</h3>
            <p className="muted">Bars show distinct students with AI entries, from least to most. Assignments without AI entries are not shown.</p>
            {semesterIds.map((id) => (
              <SemesterChart key={id} name={semesters.find((semester) => semester.id === id)?.name ?? `Semester #${id}`} assignments={data.charts.get(id) ?? []} />
            ))}
          </section>
          <label className="field stats-assignment">
            <span>Homework assignment</span>
            <select value={selectedIndex} onChange={(event) => setSelectedIndex(event.target.value)}>
              <option value="">Choose an assignment...</option>
              {data.assignments.map((name, index) => (
                <option key={name} value={String(index)}>{name || '(Untitled assignment)'}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {assignment !== undefined && <AssignmentEntries searchTerm={assignment} semesterId={semesterId} semesters={semesters} />}
    </div>
  )
}
