import { useEffect, useMemo, useState } from 'react'
import { readAll } from '../lib/readAll'
import { normalizeHomework } from '../lib/assignment'
import type { Semester } from '../lib/semester'
import { buildBreakdowns, buildStudentTimeline, type BreakdownItem, type SemesterBreakdowns, type StatsStudent } from '../lib/statsBreakdowns'
import { formatDate, formatShortDate } from '../lib/format'
import { supabase } from '../lib/supabase'
import AssignmentEntries from './AssignmentEntries'
import CheckboxDropdown from './CheckboxDropdown'
import DatePicker from './DatePicker'
import Dropdown from './Dropdown'

interface ChartEntry {
  id: number
  assignment: string
  student_id: number
  resolved: boolean
  date: string
}

interface AssignmentStat {
  assignment: string
  studentCount: number
}

// Everything the page loads; the filters are applied to this in the browser.
interface RawStats {
  entries: ChartEntry[]
  students: StatsStudent[]
  actions: { student_id: number; date: string }[] | null // null when the actions couldn't be loaded
}

interface StatsData {
  assignments: string[]
  charts: Map<number, AssignmentStat[]>
  breakdowns: Map<number, SemesterBreakdowns>
  actionBreakdowns: Map<number, SemesterBreakdowns> | null
  timeline: { date: string; count: number }[]
  entryIds: Set<number> // the entries that pass the filters
  totalEntries: number
  totalResolves: number
  totalActions: number | null
}

interface Filters {
  from: string // yyyy-mm-dd, '' = no start
  to: string // '' = no end
  lectures: number[] | null // null = every lecture section
  labs: number[] | null // null = every lab section; NO_LAB stands for students without a lab
  attendance: 'all' | 'online' | 'inPerson'
}

const NO_LAB = -1
const NO_FILTERS: Filters = { from: '', to: '', lectures: null, labs: null, attendance: 'all' }

async function loadActions(semesterId: number | null): Promise<RawStats['actions']> {
  try {
    return await readAll<{ student_id: number; date: string }>((from, to) =>
      supabase.rpc('read_actions', semesterId === null ? {} : { p_semester_id: semesterId })
        .select('student_id, date')
        .range(from, to),
    )
  } catch {
    return null
  }
}

async function loadStats(semesterId: number | null): Promise<RawStats> {
  const [entries, students, actions] = await Promise.all([
    readAll<ChartEntry>((from, to) =>
      supabase.rpc('read_entries', semesterId === null ? {} : { p_semester_id: semesterId })
        .select('id, assignment, student_id, resolved, date')
        .range(from, to),
    ),
    readAll<StatsStudent>((from, to) =>
      supabase.rpc('read_students', semesterId === null ? {} : { p_semester_id: semesterId })
        .select('id, net_id, semester_id, lecture_section, lab_section, online')
        .range(from, to),
    ),
    loadActions(semesterId),
  ])
  return { entries, students, actions }
}

function computeStats(raw: RawStats, filters: Filters, semesterId: number | null): StatsData {
  const inDates = (date: string) => (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to)
  const students = raw.students.filter((student) =>
    (filters.lectures === null || filters.lectures.includes(student.lecture_section)) &&
    (filters.labs === null || filters.labs.includes(student.lab_section ?? NO_LAB)) &&
    (filters.attendance === 'all' || student.online === (filters.attendance === 'online')),
  )
  const studentIds = new Set(students.map((student) => student.id))
  const entries = raw.entries.filter((entry) => studentIds.has(entry.student_id) && inDates(entry.date))
  const actions = raw.actions?.filter((action) => studentIds.has(action.student_id) && inDates(action.date)) ?? null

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
    const assignment = normalizeHomework(entry.assignment)
    let studentSet = assignments.get(assignment)
    if (!studentSet) {
      studentSet = new Set()
      assignments.set(assignment, studentSet)
    }
    studentSet.add(entry.student_id)
  }

  const charts = new Map<number, AssignmentStat[]>()
  for (const [id, assignments] of groups) {
    charts.set(id, [...assignments].map(([assignment, studentSet]) => ({
      assignment,
      studentCount: studentSet.size,
    })).sort((a, b) => a.studentCount - b.studentCount || a.assignment.localeCompare(b.assignment)))
  }
  return {
    assignments: [...new Set(entries.map((entry) => normalizeHomework(entry.assignment)))].sort((a, b) => a.localeCompare(b)),
    charts,
    breakdowns,
    actionBreakdowns: actions === null ? null : buildBreakdowns(students, actions),
    timeline: buildStudentTimeline(entries, students),
    entryIds: new Set(entries.map((entry) => entry.id)),
    totalEntries: entries.length,
    totalResolves: entries.filter((entry) => entry.resolved).length,
    totalActions: actions === null ? null : actions.length,
  }
}

// Assignments with the most and fewest students using AI (counted across every semester shown),
// and the average number of AI entries per assignment.
function summarize(data: StatsData) {
  const students = new Map<string, number>()
  for (const chart of data.charts.values()) {
    for (const item of chart) students.set(item.assignment, (students.get(item.assignment) ?? 0) + item.studentCount)
  }
  const counts = [...students.values()]
  const most = Math.max(...counts)
  const fewest = Math.min(...counts)
  const named = (count: number) =>
    [...students].filter(([, n]) => n === count).map(([name]) => name || '(Untitled assignment)').join(', ')
  return {
    most, mostNames: named(most), fewest, fewestNames: named(fewest),
    average: Math.floor(data.totalEntries / data.assignments.length),
  }
}

function SectionBreakdown({ title, semesterIds, semesters, breakdowns, category, stat }: {
  title: string
  semesterIds: number[]
  semesters: Semester[]
  breakdowns: Map<number, SemesterBreakdowns>
  category: keyof SemesterBreakdowns
  stat: 'AI entry' | 'action'
}) {
  return (
    <section className="stats-chart">
      <h3>{title}</h3>
      <p className="muted">Distinct students with at least one {stat}. Sections are based on current student records.</p>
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

function SemesterChart({
  name,
  assignments,
  selected,
  onSelect,
}: {
  name: string
  assignments: AssignmentStat[]
  selected: string | null // the assignment chosen in the dropdown, highlighted here
  onSelect: (assignment: string) => void
}) {
  const maxCount = assignments.reduce((max, item) => Math.max(max, item.studentCount), 0)

  return (
    <section className="semester-chart">
      <h4>{name}</h4>
      {assignments.length === 0 ? (
        <p className="muted">No AI entries recorded for this semester.</p>
      ) : (
        <>
          <div className="chart-container" role="region" aria-label={`${name} AI usage bar chart`}>
            <ol className="chart-bars">
              {assignments.map((item) => (
                <li key={item.assignment}>
                  <button
                    type="button"
                    className={item.assignment === selected ? 'chart-bar-button selected' : 'chart-bar-button'}
                    aria-pressed={item.assignment === selected}
                    aria-label={`${item.assignment || '(Untitled assignment)'}: ${item.studentCount} ${item.studentCount === 1 ? 'student' : 'students'}. Show its AI entries`}
                    title={`${item.assignment || '(Untitled assignment)'}: ${item.studentCount} ${item.studentCount === 1 ? 'student' : 'students'}`}
                    onClick={() => onSelect(item.assignment)}
                  >
                    <div className="chart-plot">
                      <div className="chart-bar" style={{ height: `${item.studentCount / maxCount * 100}%` }}>
                        <span aria-hidden="true">{item.studentCount}</span>
                      </div>
                    </div>
                    <div className="chart-label"><strong>{item.assignment || '(Untitled assignment)'}</strong></div>
                  </button>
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
  const [raw, setRaw] = useState<RawStats | null>(null)
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [selected, setSelected] = useState<string | null>(null) // the chosen assignment, from the dropdown or a bar
  const [error, setError] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const [stat, setStat] = useState<'AI entry' | 'action'>('AI entry')
  const [criterion, setCriterion] = useState<'assignment' | keyof SemesterBreakdowns>('assignment')

  useEffect(() => {
    let cancelled = false
    loadStats(semesterId).then(
      (result) => { if (!cancelled) setRaw(result) },
      (loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Unable to load assignments.')
      },
    )
    return () => { cancelled = true }
  }, [semesterId, retryKey])

  const lectureOptions = useMemo(() =>
    [...new Set((raw?.students ?? []).map((student) => student.lecture_section))].sort((a, b) => a - b)
      .map((value) => ({ value, label: `Lecture ${value}` })), [raw])
  const labOptions = useMemo(() => {
    const students = raw?.students ?? []
    const labs = [...new Set(students.flatMap((student) => student.lab_section === null ? [] : [student.lab_section]))].sort((a, b) => a - b)
      .map((value) => ({ value, label: `Lab ${value}` }))
    return students.some((student) => student.lab_section === null) ? [...labs, { value: NO_LAB, label: 'No lab' }] : labs
  }, [raw])
  const data = useMemo(() => {
    if (raw === null) return null
    try {
      return computeStats(raw, filters, semesterId)
    } catch (computeError) {
      return computeError instanceof Error ? computeError : new Error('Unable to compute stats.')
    }
  }, [raw, filters, semesterId])
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)
  const attendanceLabels = ['Online + in person', 'Online only', 'In person only']
  const attendanceValues: Filters['attendance'][] = ['all', 'online', 'inPerson']

  const summary = data !== null && !(data instanceof Error) && data.assignments.length > 0 ? summarize(data) : null
  const assignment = selected !== null && data !== null && !(data instanceof Error) && data.assignments.includes(selected) ? selected : undefined
  // Dropdown options: a placeholder first, then every assignment (so option i is assignment i - 1).
  const options = [
    { label: 'Choose an assignment...' },
    ...(data !== null && !(data instanceof Error) ? data.assignments : []).map((name) => ({ label: name || '(Untitled assignment)' })),
  ]
  const selectedOption = assignment === undefined ? 0 : (data as StatsData).assignments.indexOf(assignment) + 1
  const semesterName = semesters.find((semester) => semester.id === semesterId)?.name ?? 'All semesters'
  const semesterIds = semesterId === null
    ? [...semesters.map((semester) => semester.id), ...new Set([...(data instanceof Error ? [] : data?.charts.keys() ?? []), ...(data instanceof Error ? [] : data?.breakdowns.keys() ?? [])].filter((id) => !semesters.some((semester) => semester.id === id)))]
    : [semesterId]
  const timelineMax = data === null || data instanceof Error ? 0 : data.timeline.reduce((max, point) => Math.max(max, point.count), 0)
  const criteria: { value: 'assignment' | keyof SemesterBreakdowns; label: string }[] = [
    ...(stat === 'AI entry' ? [{ value: 'assignment' as const, label: 'Assignment' }] : []),
    { value: 'lecture', label: 'Lecture section' },
    { value: 'lab', label: 'Lab section' },
    { value: 'attendance', label: 'Online / in person' },
  ]
  const selectedBreakdowns = data === null || data instanceof Error
    ? null
    : stat === 'AI entry' ? data.breakdowns : data.actionBreakdowns

  return (
    <div className="stats-page">
      <header>
        <h2>Assignment Stats</h2>
        <p className="muted">Semester: {semesterName}</p>
      </header>
      {error || data instanceof Error ? (
        <div className="stats-error">
          <p className="error" role="alert">Could not load chart and assignments: {error ?? (data as Error).message}</p>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => {
            setError(null)
            setRaw(null)
            setRetryKey((key) => key + 1)
          }}>Try again</button>
        </div>
      ) : data === null ? (
        <p className="muted" role="status">Loading assignments...</p>
      ) : (
        <>
          <section className="stats-filters" aria-label="Filters">
            <div className="filter-row">
              <div className="field">
                <span>From</span>
                <DatePicker label="From" value={filters.from} max={filters.to || undefined} onChange={(from) => setFilters({ ...filters, from })} />
              </div>
              <div className="field">
                <span>To</span>
                <DatePicker label="To" value={filters.to} min={filters.from || undefined} onChange={(to) => setFilters({ ...filters, to })} />
              </div>
              <div className="field">
                <span>Online / in person</span>
                <Dropdown
                  options={attendanceLabels.map((label) => ({ label }))}
                  value={attendanceValues.indexOf(filters.attendance)}
                  onChange={(index) => setFilters({ ...filters, attendance: attendanceValues[index] })}
                  label="Online or in person"
                />
              </div>
              <div className="field">
                <span>Lecture sections</span>
                <CheckboxDropdown label="Lecture sections" options={lectureOptions} selected={filters.lectures} onChange={(lectures) => setFilters({ ...filters, lectures })} />
              </div>
              <div className="field">
                <span>Lab sections</span>
                <CheckboxDropdown label="Lab sections" options={labOptions} selected={filters.labs} onChange={(labs) => setFilters({ ...filters, labs })} />
              </div>
              {filtered && <button type="button" className="btn btn-secondary btn-small" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>}
            </div>
          </section>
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
          {summary && (
            <div className="stats-totals stats-extra" aria-label="Assignment statistics">
              <div className="student-stat">
                <strong>{summary.mostNames}</strong>
                <span>Most AI Usage ({summary.most} {summary.most === 1 ? 'student' : 'students'})</span>
              </div>
              <div className="student-stat">
                <strong>{summary.fewestNames}</strong>
                <span>Least AI Usage ({summary.fewest} {summary.fewest === 1 ? 'student' : 'students'})</span>
              </div>
              <div className="student-stat">
                <strong>{summary.average}</strong>
                <span>Average AI Entries per Assignment</span>
              </div>
            </div>
          )}
          <section className="stats-chart">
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
          </section>
          <div className="stats-breakdown-picker" aria-label="Choose a statistics breakdown">
            <span>Choose to see:</span>
            <Dropdown
              label="Statistic"
              options={[{ label: 'AI entries' }, { label: 'Actions' }]}
              value={stat === 'AI entry' ? 0 : 1}
              onChange={(index) => {
                setStat(index === 0 ? 'AI entry' : 'action')
                if (index === 1 && criterion === 'assignment') setCriterion('lecture')
              }}
            />
            <span>by</span>
            <Dropdown
              label="Breakdown criteria"
              options={criteria}
              value={criteria.findIndex((item) => item.value === criterion)}
              onChange={(index) => setCriterion(criteria[index].value)}
            />
          </div>
          {criterion !== 'assignment' && (
            selectedBreakdowns === null ? (
              <p className="error" role="alert">Could not load actions for this breakdown. Try reloading the page.</p>
            ) : (
              <SectionBreakdown
                title={`${stat === 'AI entry' ? 'AI entries' : 'Actions'} by ${criteria.find((item) => item.value === criterion)?.label.toLowerCase()}`}
                semesterIds={semesterIds}
                semesters={semesters}
                breakdowns={selectedBreakdowns}
                category={criterion}
                stat={stat}
              />
            )
          )}
          {criterion === 'assignment' && (data.assignments.length === 0 ? (
            <p className="muted">No assignments with AI entries in {semesterId === null ? 'any semester' : 'this semester'}.</p>
          ) : (
            <>
              <section className="stats-chart" aria-labelledby="stats-chart-heading">
                <h3 id="stats-chart-heading">AI usage by assignment</h3>
                <p className="muted">Bars show distinct students with AI entries, from least to most. Assignments without AI entries are not shown.</p>
                {semesterIds.map((id) => (
                  <SemesterChart key={id} name={semesters.find((semester) => semester.id === id)?.name ?? `Semester #${id}`} assignments={data.charts.get(id) ?? []} selected={assignment ?? null} onSelect={setSelected} />
                ))}
              </section>
              <div className="field stats-assignment">
                <span>Homework assignment</span>
                <Dropdown
                  options={options}
                  value={selectedOption}
                  onChange={(index) => setSelected(index === 0 ? null : data.assignments[index - 1])}
                  label="Homework assignment"
                />
              </div>
            </>
          ))}
        </>
      )}
      {criterion === 'assignment' && assignment !== undefined && data !== null && !(data instanceof Error) && <AssignmentEntries searchTerm={assignment} semesterId={semesterId} semesters={semesters} entryNotes allowedIds={data.entryIds} />}
    </div>
  )
}
