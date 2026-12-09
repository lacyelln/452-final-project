import { useEffect, useState } from 'react'
import { readAll } from '../lib/readAll'
import type { Semester } from '../lib/semester'
import { buildBreakdowns, buildStudentTimeline, type BreakdownItem, type SemesterBreakdowns, type StatsStudent } from '../lib/statsBreakdowns'
import { formatDate, formatShortDate } from '../lib/format'
import { supabase } from '../lib/supabase'
import AssignmentEntries from './AssignmentEntries'

interface ChartEntry {
  assignment: string
  student_id: number
  resolved: boolean
  date: string
}

interface AssignmentStat {
  assignment: string
  studentCount: number
}

interface StatsData {
  assignments: string[]
  charts: Map<number, AssignmentStat[]>
  breakdowns: Map<number, SemesterBreakdowns>
  timeline: { date: string; count: number }[]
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
  const [entries, students, totalActions] = await Promise.all([
    readAll<ChartEntry>((from, to) =>
      supabase.rpc('read_entries', semesterId === null ? {} : { p_semester_id: semesterId })
        .select('assignment, student_id, resolved, date')
        .range(from, to),
    ),
    readAll<StatsStudent>((from, to) =>
      supabase.rpc('read_students', semesterId === null ? {} : { p_semester_id: semesterId })
        .select('id, net_id, semester_id, lecture_section, lab_section, online')
        .range(from, to),
    ),
    loadActionCount(semesterId),
  ])

  const breakdowns = buildBreakdowns(students, entries)
  const studentSemesters = new Map(students.map((student) => [student.id, student.semester_id]))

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
    breakdowns,
    timeline: buildStudentTimeline(entries, students),
    totalEntries: entries.length,
    totalResolves: entries.filter((entry) => entry.resolved).length,
    totalActions,
  }
}

function SectionBreakdown({ title, semesterIds, semesters, breakdowns, category }: {
  title: string
  semesterIds: number[]
  semesters: Semester[]
  breakdowns: Map<number, SemesterBreakdowns>
  category: keyof SemesterBreakdowns
}) {
  return (
    <section className="stats-chart">
      <h3>{title}</h3>
      <p className="muted">Distinct students with at least one AI entry. Sections are based on current student records.</p>
      {semesterIds.length === 0 && <p className="muted">No students to display.</p>}
      {semesterIds.map((id) => {
        const items: BreakdownItem[] = breakdowns.get(id)?.[category] ?? []
        const maxCount = items.reduce((max, item) => Math.max(max, item.studentCount), 0)
        return (
          <div className="semester-chart" key={id}>
            <h4>{semesters.find((semester) => semester.id === id)?.name ?? `Semester #${id}`}</h4>
            {items.length === 0 ? <p className="muted">No students in this semester.</p> : (
              <ul className={category === 'attendance' ? 'stats-breakdown-list' : 'stats-horizontal-chart'}>
                {items.map((item) => (
                  <li key={item.label}>
                    <div className="stats-breakdown-row">
                      <span>{item.label}</span>
                      <strong>{item.studentCount} {item.studentCount === 1 ? 'student' : 'students'}</strong>
                    </div>
                    {category !== 'attendance' && (
                      <div className="stats-horizontal-track" aria-hidden="true">
                        <div className="stats-horizontal-bar" style={{ width: `${maxCount === 0 ? 0 : item.studentCount / maxCount * 100}%` }} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </section>
  )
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
          <div className="chart-container" role="region" aria-label={`${name} AI usage bar chart`}>
            <ol className="chart-bars">
              {assignments.map((item) => (
                <li key={item.assignment} title={`${item.assignment || '(Untitled assignment)'}: ${item.studentCount} ${item.studentCount === 1 ? 'student' : 'students'}`}>
                  <div className="chart-plot">
                    <div className="chart-bar" style={{ height: `${item.studentCount / maxCount * 100}%` }}>
                      <span aria-hidden="true">{item.studentCount}</span>
                    </div>
                  </div>
                  <div className="chart-label"><strong>{item.assignment || '(Untitled assignment)'}</strong></div>
                  <span className="visually-hidden">{item.studentCount} {item.studentCount === 1 ? 'student' : 'students'}</span>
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
  const [showTimeline, setShowTimeline] = useState(false)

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
    ? [...semesters.map((semester) => semester.id), ...new Set([...(data?.charts.keys() ?? []), ...(data?.breakdowns.keys() ?? [])].filter((id) => !semesters.some((semester) => semester.id === id)))]
    : [semesterId]
  const timelineMax = data?.timeline.reduce((max, point) => Math.max(max, point.count), 0) ?? 0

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
          <section className="stats-chart">
            <div>
              <button type="button" className="btn btn-secondary btn-small" aria-expanded={showTimeline} aria-controls={showTimeline ? 'ai-entry-timeline' : undefined} onClick={() => setShowTimeline((open) => !open)}>
                {showTimeline ? 'Hide timeline' : 'View timeline'}
              </button>
            </div>
            {showTimeline && (
              <div id="ai-entry-timeline" className="semester-chart">
                <h4>AI entry timeline</h4>
                <p className="muted">Distinct students with AI entries across all assignments, earliest first. Only dates with entries are shown; spacing does not reflect elapsed time. Entry dates may differ from when AI was used.</p>
                {data.timeline.length === 0 ? <p className="muted">No AI entries recorded.</p> : (
                  <div className="timeline-scroll" role="region" aria-label="Students with AI entries by date" tabIndex={0}>
                    <ol className="timeline-bars">
                      {data.timeline.map((point) => (
                        <li key={point.date}>
                          <div className="timeline-plot">
                            <div className="timeline-bar" style={{ height: `${point.count / timelineMax * 100}%` }}>
                              <span aria-hidden="true">{point.count}</span>
                            </div>
                          </div>
                          <div className="timeline-date">
                            <time dateTime={point.date} aria-label={formatDate(point.date)}>{formatShortDate(point.date)}</time>
                          </div>
                          <span className="visually-hidden">{point.count} {point.count === 1 ? 'student' : 'students'}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </section>
          <SectionBreakdown title="AI usage by lecture section" semesterIds={semesterIds} semesters={semesters} breakdowns={data.breakdowns} category="lecture" />
          <SectionBreakdown title="AI usage by lab section" semesterIds={semesterIds} semesters={semesters} breakdowns={data.breakdowns} category="lab" />
          <SectionBreakdown title="AI usage: online vs. in person" semesterIds={semesterIds} semesters={semesters} breakdowns={data.breakdowns} category="attendance" />
          {data.assignments.length === 0 ? (
            <p className="muted">No assignments with AI entries in {semesterId === null ? 'any semester' : 'this semester'}.</p>
          ) : (
            <>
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
        </>
      )}
      {assignment !== undefined && <AssignmentEntries searchTerm={assignment} semesterId={semesterId} semesters={semesters} />}
    </div>
  )
}
