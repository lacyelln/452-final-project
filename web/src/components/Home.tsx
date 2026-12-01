import { useEffect, useState, type FormEvent } from "react";
import type { Semester } from "../lib/semester";
import { supabase } from "../lib/supabase";
import AssignmentEntries from "./AssignmentEntries";
import DraftPage, { type DraftPageName } from "./DraftPage";
import HoverTip from "./HoverTip";
import { loadStudentHistory, type History } from "../lib/studentHistory";
import StudentHistory from "./StudentHistory";

type SearchMode = "students" | "assignments";

interface StudentResult {
	id: number;
	semester_id: number;
	full_name: string;
	lecture_section: number;
	lab_section: number | null; // a student can have no lab section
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

interface StaffRow {
	first_name: string;
	last_name: string;
	sections: number[] | null;
}

// A temporary lookup built each time the list loads: section number -> the active staff who have
// that section (read_staff, already ordered by name). Lab and lecture numbers never overlap, so
// one table covers both. If staff can't be loaded the table is just empty and the tooltips say so.
async function fetchSectionStaff(): Promise<Map<number, string[]>> {
	const table = new Map<number, string[]>();
	const { data, error } = await supabase.rpc("read_staff", { p_active: true });
	if (error) return table;
	for (const staff of (data ?? []) as StaffRow[]) {
		const name = `${staff.first_name} ${staff.last_name}`;
		for (const section of staff.sections ?? []) {
			table.set(section, [...(table.get(section) ?? []), name]);
		}
	}
	return table;
}

const staffList = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

// "Lecture 11" / "Lab 8"; hovering (or focusing) it lists that section's staff: "Jane Doe and John Smith".
function SectionLabel({ label, section, staff }: { label: string; section: number; staff: string[] | undefined }) {
	const names = staff && staff.length > 0 ? staffList.format(staff) : "No staff assigned";
	return <HoverTip label={`${label} ${section}`} tip={names} />;
}

function StudentSearchResult({
	student,
	semesterName,
	showSemester,
	semesterId,
	sectionStaff,
}: {
	student: StudentResult;
	semesterName: string;
	showSemester: boolean; // only when All semesters is selected; otherwise the navbar already says which
	semesterId: number | null; // the page's semester setting, which the history follows
	sectionStaff: Map<number, string[]>;
}) {
	const [open, setOpen] = useState(false);
	const [closing, setClosing] = useState(false); // the collapse animation is playing
	const [loading, setLoading] = useState(false);
	const [history, setHistory] = useState<History | null>(null);
	const [historyError, setHistoryError] = useState<string | null>(null);
	const panelId = `student-history-${student.id}`;
	const details = [showSemester && semesterName, student.online && "Online"].filter(Boolean).join(" · ");

	// Once the collapse animation has played, actually remove the panel.
	function finishClosing() {
		setOpen(false);
		setClosing(false);
		setHistory(null);
		setHistoryError(null);
	}

	// Safety net in case the animation-end event never fires (for example if animations are off).
	useEffect(() => {
		if (!closing) return;
		const timer = window.setTimeout(finishClosing, 600);
		return () => window.clearTimeout(timer);
	}, [closing]);

	// Opening fetches first (spinner in the button), then the panel drops in. Closing plays that in reverse.
	async function toggle() {
		if (open) {
			setClosing(true);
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
					<SectionLabel
						label="Lecture"
						section={student.lecture_section}
						staff={sectionStaff.get(student.lecture_section)}
					/>
					{student.lab_section !== null ? (
						<SectionLabel label="Lab" section={student.lab_section} staff={sectionStaff.get(student.lab_section)} />
					) : (
						<span>No lab</span>
					)}
					{details && <span>{details}</span>}
				</div>
				<button
					type="button"
					className="history-toggle"
					aria-expanded={open}
					aria-controls={open ? panelId : undefined}
					aria-busy={loading}
					aria-label={`See more about ${student.full_name}, ${student.net_id}`}
					disabled={loading || closing}
					onClick={toggle}
				>
					See more {loading ? <span className="spinner" aria-hidden="true" /> : open ? "▴" : "▾"}
				</button>
			</div>
			{open && (
				<div
					id={panelId}
					className={closing ? "history-reveal closing" : "history-reveal"}
					onAnimationEnd={(event) => {
						if (closing && event.target === event.currentTarget) finishClosing();
					}}
				>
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
	sectionStaff: Map<number, string[]>;
}

export default function Home({
	semesters,
	semesterId,
	refreshKey,
}: {
	semesters: Semester[];
	semesterId: number | null;
	refreshKey: number; // changes when students were added elsewhere, so the list reloads
}) {
	const [draftPage, setDraftPage] = useState<DraftPageName | null>(null);
	const [mode, setMode] = useState<SearchMode>("students");
	const [query, setQuery] = useState("");
	const [studentTerm, setStudentTerm] = useState(""); // the submitted student search ('' = everyone)
	const [loaded, setLoaded] = useState<Loaded | null>(null);
	const [searchedAssignment, setSearchedAssignment] = useState("");
	const [assignmentSearchVersion, setAssignmentSearchVersion] = useState(0);
	const [formError, setFormError] = useState<string | null>(null);

	// The student list is a function of (semester, search). Whenever either changes, load the new
	// list; "busy" is simply "the list on screen answers a different question than the current one".
	const requestKey = `${semesterId ?? "all"}|${studentTerm}|${refreshKey}`;
	useEffect(() => {
		if (mode !== "students") return;
		let cancelled = false;
		Promise.all([fetchStudents(studentTerm, semesterId), fetchSectionStaff()]).then(([result, sectionStaff]) => {
			if (!cancelled) setLoaded({ key: requestKey, term: studentTerm, semesterId, ...result, sectionStaff });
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

	if (draftPage !== null) {
		return <DraftPage page={draftPage} semesters={semesters} semesterId={semesterId} onBack={() => setDraftPage(null)} />;
	}

	return (
		<div className="home">
			<div className="home-actions">
				<div className="home-action-buttons" role="group" aria-label="Tools">
					<button type="button" className="btn btn-secondary" onClick={() => setDraftPage("entry")}>Add AI Entry</button>
					<button type="button" className="btn btn-secondary" onClick={() => setDraftPage("action")}>Add Action</button>
					<button type="button" className="btn btn-secondary" onClick={() => setDraftPage("stats")}>Stats</button>
				</div>
			</div>
			<header className="home-intro">
				<h2>Find a student or assignment</h2>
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
				<AssignmentEntries
					key={assignmentSearchVersion}
					searchTerm={searchedAssignment}
					semesterId={semesterId}
					semesters={semesters}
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
									sectionStaff={loaded.sectionStaff}
								/>
							))}
						</ul>
					)}
				</section>
			)}
		</div>
	);
}
