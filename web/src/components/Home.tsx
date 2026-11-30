import { useEffect, useState, type FormEvent } from "react";
import type { Semester } from "../lib/semester";
import { supabase } from "../lib/supabase";
import AssignmentStats from "./AssignmentStats";
import { loadStudentHistory, type History } from "../lib/studentHistory";
import StudentHistory from "./StudentHistory";

type SearchMode = "students" | "assignments";

interface StudentResult {
	id: number;
	semester_id: number;
	full_name: string;
	lecture_section: number;
	lab_section: number;
	net_id: string;
	online: boolean;
}

const RESULT_LIMIT = 50;

// Alphabetical by full name (ignoring case); the same name in several semesters lists the newest first.
function sortStudents(students: StudentResult[]): StudentResult[] {
	return [...students].sort(
		(a, b) =>
			a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" }) || b.semester_id - a.semester_id,
	);
}

// Students for the chosen semester (or every semester when semester is null). An empty term
// lists everyone; otherwise it matches the term as a name or as a Net ID. All through read_students.
async function fetchStudents(
	term: string,
	semester: number | null,
): Promise<{ students: StudentResult[]; error: string | null }> {
	const scope = semester === null ? {} : { p_semester_id: semester };

	if (!term) {
		const { data, error } = await supabase.rpc("read_students", scope);
		if (error) return { students: [], error: error.message };
		return { students: sortStudents((data ?? []) as StudentResult[]), error: null };
	}

	const [byName, byNetId] = await Promise.all([
		supabase.rpc("read_students", { ...scope, p_full_name: term }).limit(RESULT_LIMIT),
		supabase.rpc("read_students", { ...scope, p_net_id: term }).limit(RESULT_LIMIT),
	]);
	if (byName.error) return { students: [], error: byName.error.message };
	if (byNetId.error) return { students: [], error: byNetId.error.message };

	const students = new Map<number, StudentResult>();
	for (const student of [...(byName.data ?? []), ...(byNetId.data ?? [])] as StudentResult[]) {
		students.set(student.id, student);
	}
	return { students: sortStudents([...students.values()]), error: null };
}

function StudentSearchResult({
	student,
	semesterName,
	showSemester,
	semesterId,
}: {
	student: StudentResult;
	semesterName: string;
	showSemester: boolean; // only when All semesters is selected; otherwise the navbar already says which
	semesterId: number | null; // the page's semester setting, which the history follows
}) {
	const [open, setOpen] = useState(false);
	const [loading, setLoading] = useState(false);
	const [history, setHistory] = useState<History | null>(null);
	const [historyError, setHistoryError] = useState<string | null>(null);
	const panelId = `student-history-${student.id}`;
	const details = [showSemester && semesterName, student.online && "Online"].filter(Boolean).join(" · ");

	// Opening fetches first (spinner in the button), then the panel drops in. Closing just hides it.
	async function toggle() {
		if (open) {
			setOpen(false);
			setHistory(null);
			setHistoryError(null);
			return;
		}
		setLoading(true);
		try {
			setHistory(await loadStudentHistory(student.net_id, semesterId));
			setHistoryError(null);
		} catch (error) {
			setHistory(null);
			setHistoryError(error instanceof Error ? error.message : "Unable to load.");
		}
		setLoading(false);
		setOpen(true);
	}

	return (
		<li className="search-result">
			<div className="student-result-top">
				<div className="student-result-info">
					<strong>{student.full_name}</strong>
					<span className="student-netid">(netId: {student.net_id})</span>
					<span>
						Lecture {student.lecture_section} · Lab {student.lab_section}
					</span>
					{details && <span>{details}</span>}
				</div>
				<button
					type="button"
					className="history-toggle"
					aria-expanded={open}
					aria-controls={open ? panelId : undefined}
					aria-busy={loading}
					aria-label={`See more about ${student.full_name}, ${student.net_id}`}
					disabled={loading}
					onClick={toggle}
				>
					See more {loading ? <span className="spinner" aria-hidden="true" /> : open ? "▴" : "▾"}
				</button>
			</div>
			{open && (
				<div id={panelId} className="history-reveal">
					<div className="history-reveal-inner">
						<div className="history-panel">
							{history ? (
								<StudentHistory history={history} showSemester={semesterId === null} />
							) : (
								<p className="error" role="alert">
									Could not load more: {historyError}
								</p>
							)}
						</div>
					</div>
				</div>
			)}
		</li>
	);
}

interface Loaded {
	key: string; // which semester + search this list answers
	term: string;
	semesterId: number | null;
	students: StudentResult[];
	error: string | null;
}

export default function Home({ semesters, semesterId }: { semesters: Semester[]; semesterId: number | null }) {
	const [mode, setMode] = useState<SearchMode>("students");
	const [query, setQuery] = useState("");
	const [studentTerm, setStudentTerm] = useState(""); // the submitted student search ('' = everyone)
	const [loaded, setLoaded] = useState<Loaded | null>(null);
	const [searchedAssignment, setSearchedAssignment] = useState("");
	const [assignmentSearchVersion, setAssignmentSearchVersion] = useState(0);
	const [formError, setFormError] = useState<string | null>(null);

	// The student list is a function of (semester, search). Whenever either changes, load the new
	// list; "busy" is simply "the list on screen answers a different question than the current one".
	const requestKey = `${semesterId ?? "all"}|${studentTerm}`;
	useEffect(() => {
		if (mode !== "students") return;
		let cancelled = false;
		fetchStudents(studentTerm, semesterId).then((result) => {
			if (!cancelled) setLoaded({ key: requestKey, term: studentTerm, semesterId, ...result });
		});
		return () => {
			cancelled = true;
		};
	}, [mode, studentTerm, semesterId, requestKey]);

	const busy = mode === "students" && loaded?.key !== requestKey;
	const error = formError ?? (mode === "students" ? (loaded?.error ?? null) : null);

	function changeMode(nextMode: SearchMode) {
		setMode(nextMode);
		setQuery("");
		setFormError(null);
		setSearchedAssignment("");
		if (nextMode === "students") setStudentTerm("");
	}

	function search(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const searchTerm = query.trim();
		setFormError(null);

		if (mode === "students") {
			setStudentTerm(searchTerm); // an empty box lists everyone again
			return;
		}
		if (!searchTerm) {
			setFormError("Enter an assignment to search.");
			setSearchedAssignment("");
			return;
		}
		setSearchedAssignment(searchTerm);
		setAssignmentSearchVersion((version) => version + 1);
	}

	const semesterNames = new Map(semesters.map((semester) => [semester.id, semester.name]));
	const nameOf = (id: number) => semesterNames.get(id) ?? `Semester #${id}`;
	const students = loaded?.error ? [] : (loaded?.students ?? []);
	const resultCount = students.length;

	return (
		<div className="home">
			<header className="home-intro">
				<h2>Find a student or assignment</h2>
				<p className="muted">Search registered students or assignments in recorded AI-use entries.</p>
			</header>

			<form className="home-search" onSubmit={search}>
				<div className="search-modes" role="group" aria-label="Choose what to search">
					<button
						type="button"
						className={mode === "students" ? "search-mode active" : "search-mode"}
						aria-pressed={mode === "students"}
						disabled={busy}
						onClick={() => changeMode("students")}
					>
						Students
					</button>
					<button
						type="button"
						className={mode === "assignments" ? "search-mode active" : "search-mode"}
						aria-pressed={mode === "assignments"}
						disabled={busy}
						onClick={() => changeMode("assignments")}
					>
						Assignments
					</button>
				</div>
				<label className="visually-hidden" htmlFor="home-search-input">
					{mode === "students" ? "Search by student name or Net ID" : "Search assignment names"}
				</label>
				<input
					id="home-search-input"
					className="home-search-input"
					type="search"
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder={mode === "students" ? "Student name or Net ID" : "Assignment name"}
					maxLength={100}
					disabled={busy}
					required={mode === "assignments"}
				/>
				<button className="btn home-search-button" type="submit" disabled={busy}>
					{busy ? "Searching..." : "Search"}
				</button>
			</form>

			{error && (
				<p className="error search-message" role="alert">
					{error}
				</p>
			)}

			{mode === "assignments" && searchedAssignment && (
				<AssignmentStats
					key={assignmentSearchVersion}
					searchTerm={searchedAssignment}
					semesterId={semesterId}
				/>
			)}

			{mode === "students" && loaded !== null && !loaded.error && (
				<section className="search-results" aria-live="polite">
					<h3>
						{resultCount === 0
							? "No results found"
							: loaded.term === ""
								? `${loaded.semesterId === null ? "All students" : `Students in ${nameOf(loaded.semesterId)}`} (${resultCount})`
								: resultCount === RESULT_LIMIT
									? `Showing up to ${RESULT_LIMIT} results`
									: `${resultCount} result${resultCount === 1 ? "" : "s"}`}
					</h3>

					{resultCount > 0 && (
						<ul className="result-list">
							{students.map((student) => (
								<StudentSearchResult
									key={`${student.id}-${semesterId ?? "all"}`}
									student={student}
									semesterName={nameOf(student.semester_id)}
									showSemester={loaded.semesterId === null}
									semesterId={semesterId}
								/>
							))}
						</ul>
					)}
				</section>
			)}
		</div>
	);
}
