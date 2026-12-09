import { useEffect, useState, type FormEvent } from "react";
import type { Semester } from "../lib/semester";
import type { ActionType } from "../lib/action";
import { supabase } from "../lib/supabase";
import { externalUrl } from "../lib/format";
import ActionCard from "./ActionCard";
import DraftPage from "./DraftPage";
import EditStudent, { type StudentResult } from "./EditStudent";
import EntryDetails from "./EntryDetails";
import HoverTip from "./HoverTip";
import PopupDialog from "./PopupDialog";
import { loadStudentHistory, type History } from "../lib/studentHistory";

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
	selected,
	onSelect,
	onAdd,
	onStudentSaved,
}: {
	student: StudentResult;
	semesterName: string;
	showSemester: boolean; // only when All semesters is selected; otherwise the navbar already says which
	semesterId: number | null; // the page's semester setting, which the history follows
	sectionStaff: Map<number, string[]>;
	selected: boolean;
	onSelect: () => void;
	onAdd: (page: "entry" | "action") => void;
	onStudentSaved: (student: StudentResult) => void;
}) {
	const [history, setHistory] = useState<History | null>(null);
	const [historyError, setHistoryError] = useState<string | null>(null);
	const [retryKey, setRetryKey] = useState(0);
	const [activeDialog, setActiveDialog] = useState<{ id: number; type: "entry" | "action" } | null>(null);
	const [unresolveEntry, setUnresolveEntry] = useState<{ id: number; assignment: string } | null>(null);
	const [unresolveNote, setUnresolveNote] = useState("");
	const [unresolving, setUnresolving] = useState(false);
	const [unresolveError, setUnresolveError] = useState<string | null>(null);
	const [editingStudent, setEditingStudent] = useState(false);
	const details = [showSemester && semesterName, student.online && "Online"].filter(Boolean).join(" · ");

	useEffect(() => {
		if (!selected) return;
		let cancelled = false;
		loadStudentHistory(student.net_id, semesterId).then(
			(result) => { if (!cancelled) setHistory(result); },
			(error: unknown) => {
				if (!cancelled) setHistoryError(error instanceof Error ? error.message : "Unable to load.");
			},
		);
		return () => { cancelled = true; };
	}, [selected, student.net_id, semesterId, retryKey]);

	async function saveAction(actionType: ActionType, description: string) {
		const { error } = await supabase.rpc("create_action", {
			p_student_id: student.id,
			p_action_type: actionType,
			p_description: description,
		});
		if (error) throw new Error(error.message);
		setRetryKey((key) => key + 1);
	}

	async function setEntryResolved(entryId: number, resolved: boolean, note?: string) {
		const { data, error } = await supabase.rpc("set_entry_resolved", {
			p_id: entryId,
			p_resolved: resolved,
			...(note ? { p_unresolve_note: note } : {}),
		});
		if (error) throw new Error(error.message);
		const updated = Array.isArray(data) ? data[0] : data;
		if (!updated || (updated.notes !== null && typeof updated.notes !== "string")) {
			throw new Error("The updated entry was not returned by the database.");
		}
		setHistory((current) => current && {
			...current,
			entries: current.entries.map((entry) => (entry.id === entryId ? { ...entry, resolved, notes: updated.notes } : entry)),
		});
	}

	async function confirmUnresolve() {
		if (!unresolveEntry || unresolving) return;
		setUnresolving(true);
		setUnresolveError(null);
		try {
			await setEntryResolved(unresolveEntry.id, false, unresolveNote.trim());
			setUnresolveEntry(null);
		} catch (error) {
			setUnresolveError(error instanceof Error ? error.message : "Unable to unresolve entry.");
		} finally {
			setUnresolving(false);
		}
	}

	return (
		<li className="search-result">
			<div className="student-result-top">
				<div className="student-result-info">
					<button type="button" className="student-name-button" aria-expanded={selected} onClick={onSelect}>{student.full_name}</button>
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
				{selected && (
					<div className="student-result-actions">
						<button type="button" className="btn btn-secondary btn-small" aria-haspopup="dialog" onClick={() => setEditingStudent(true)}>Edit student</button>
						<button type="button" className="btn btn-secondary btn-small" disabled title="Deleting students is not available yet">Delete student</button>
					</div>
				)}
			</div>
			{selected && (
				<div className="student-summary" aria-label="Student AI activity" aria-live="polite">
					<div className="student-summary-columns">
						<div className="student-stat">
							<button type="button" className="btn btn-secondary" onClick={() => onAdd("entry")}>Add AI Entry</button>
							<strong>{history ? history.entryCount : "—"}</strong>
							<span>AI Entries</span>
						</div>
						<div className="student-stat">
							<button type="button" className="btn btn-secondary" onClick={() => onAdd("action")}>Add AI Action</button>
							<strong>{history ? history.actionCount : "—"}</strong>
							<span>AI Actions</span>
						</div>
					</div>
					{historyError ? (
						<div className="student-history-error">
							<p className="error" role="alert">Could not load student history: {historyError}</p>
							<button type="button" className="btn btn-secondary btn-small" onClick={() => {
								setHistoryError(null);
								setRetryKey((key) => key + 1);
							}}>Try again</button>
						</div>
					) : !history ? (
						<p className="muted" role="status">Loading student statistics...</p>
					) : null}
				</div>
			)}
			{selected && history && (
				<section className="student-homework">
					<h4>Homework</h4>
					{history.entries.length === 0 ? (
						<p className="muted">No AI entries to display.</p>
					) : (
						<ul className="homework-list">
							{history.entries.map((entry) => {
								const url = externalUrl(entry.submission_link);
								const entrySemester = history.semesterByStudent.get(entry.student_id) ?? "Unknown semester";
								return (
									<li key={entry.id}>
										<div className="homework-row">
											<div className="homework-info">
												<strong>{entry.assignment}</strong>
												{showSemester && <span>{entrySemester}</span>}
											</div>
											<div className="homework-submission">
												{url ? (
													<a href={url} target="_blank" rel="noopener noreferrer">View submission<span className="visually-hidden"> for {entry.assignment} (opens in a new tab)</span></a>
												) : (
													<span>Submission link unavailable</span>
												)}
											</div>
											<div className="homework-buttons">
												<button type="button" className="btn btn-secondary btn-small" aria-label={`View AI entry for ${entry.assignment}`} aria-haspopup="dialog" aria-expanded={activeDialog?.id === entry.id && activeDialog.type === "entry"} aria-controls={activeDialog?.id === entry.id && activeDialog.type === "entry" ? `entry-details-${entry.id}` : undefined} onClick={() => setActiveDialog({ id: entry.id, type: "entry" })}>View entry</button>
												{entry.resolved ? (
													<button type="button" className="btn btn-secondary btn-small" aria-label={`Unresolve ${entry.assignment}`} aria-haspopup="dialog" onClick={() => {
														setUnresolveNote("");
														setUnresolveError(null);
														setUnresolveEntry({ id: entry.id, assignment: entry.assignment });
													}}>Unresolve</button>
												) : (
													<button type="button" className="btn btn-secondary btn-small" aria-label={`Act on ${entry.assignment}`} aria-haspopup="dialog" aria-expanded={activeDialog?.id === entry.id && activeDialog.type === "action"} aria-controls={activeDialog?.id === entry.id && activeDialog.type === "action" ? `action-card-${entry.id}` : undefined} onClick={() => setActiveDialog({ id: entry.id, type: "action" })}>Act</button>
												)}
											</div>
										</div>
										{activeDialog?.id === entry.id && activeDialog.type === "action" && <ActionCard id={entry.id} assignment={entry.assignment} resolved={entry.resolved} onResolve={(value) => setEntryResolved(entry.id, value)} onSave={saveAction} onClose={() => setActiveDialog(null)} />}
										{activeDialog?.id === entry.id && activeDialog.type === "entry" && <EntryDetails entry={entry} studentName={student.full_name} netId={student.net_id} semesterName={entrySemester} author={history.staffNames.get(entry.entered_by) ?? "Unknown staff"} onClose={() => setActiveDialog(null)} />}
									</li>
								);
							})}
						</ul>
					)}
				</section>
			)}
			{unresolveEntry && (
				<PopupDialog id={`unresolve-${unresolveEntry.id}`} labelledBy={`unresolve-heading-${unresolveEntry.id}`} className="action-card" onClose={() => { if (!unresolving) setUnresolveEntry(null); }}>
					<h4 id={`unresolve-heading-${unresolveEntry.id}`}>Are you sure you want to unresolve this entry?</h4>
					<p>This will mark {unresolveEntry.assignment} as unresolved.</p>
					<label className="field">
						<span>Note (optional)</span>
						<textarea rows={4} placeholder="Add a note about unresolving" value={unresolveNote} onChange={(event) => setUnresolveNote(event.target.value)} disabled={unresolving} />
					</label>
					{unresolveError && <p className="error" role="alert">Could not unresolve: {unresolveError}</p>}
					<div className="action-card-buttons">
						<button type="button" className="btn btn-secondary btn-small" disabled={unresolving} onClick={() => setUnresolveEntry(null)}>Cancel</button>
						<button type="button" className="btn btn-small" disabled={unresolving} onClick={() => void confirmUnresolve()}>{unresolving ? "Unresolving..." : "Unresolve"}</button>
					</div>
				</PopupDialog>
			)}
			{editingStudent && <EditStudent student={student} semesterName={semesterName} onSaved={(updated) => {
				setEditingStudent(false);
				onStudentSaved(updated);
			}} onClose={() => setEditingStudent(false)} />}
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
	const [query, setQuery] = useState("");
	const [studentTerm, setStudentTerm] = useState(""); // the submitted student search ('' = everyone)
	const [loaded, setLoaded] = useState<Loaded | null>(null);
	const [selection, setSelection] = useState<{ loaded: Loaded; id: string } | null>(null);
	const [draft, setDraft] = useState<{ page: "entry" | "action"; student: StudentResult; semesterId: number | null } | null>(null);

	// The student list is a function of (semester, search). Whenever either changes, load the new
	// list; "busy" is simply "the list on screen answers a different question than the current one".
	const requestKey = `${semesterId ?? "all"}|${studentTerm}|${refreshKey}`;
	useEffect(() => {
		let cancelled = false;
		Promise.all([fetchStudents(studentTerm, semesterId), fetchSectionStaff()]).then(([result, sectionStaff]) => {
			if (!cancelled) setLoaded({ key: requestKey, term: studentTerm, semesterId, ...result, sectionStaff });
		});
		return () => {
			cancelled = true;
		};
	}, [studentTerm, semesterId, requestKey]);

	const busy = loaded?.key !== requestKey;
	const error = loaded?.error ?? null;

	function search(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSelection(null);
		setStudentTerm(query.trim());
	}

	const semesterNames = new Map(semesters.map((semester) => [semester.id, semester.name]));
	const nameOf = (id: number) => semesterNames.get(id) ?? `Semester #${id}`;
	const students = loaded?.error ? [] : (loaded?.students ?? []);
	const resultCount = students.length;
	const selectedStudentId = selection?.loaded === loaded ? selection.id : "";
	const visibleStudents = selectedStudentId
		? students.filter((student) => String(student.id) === selectedStudentId)
		: students;
	const showSuggestions =
		!busy && loaded !== null && !loaded.error && loaded.term !== "" && query.trim() === loaded.term && resultCount > 0 && selectedStudentId === "";

	// Search as the user types (a short pause after the last keystroke), so the matches appear in the dropdown.
	useEffect(() => {
		const term = query.trim();
		if (!term) return;
		const timer = setTimeout(() => setStudentTerm(term), 250);
		return () => clearTimeout(timer);
	}, [query]);

	if (draft) {
		return (
			<DraftPage
				page={draft.page}
				semesters={semesters}
				semesterId={semesterId}
				initialStudent={{
					id: String(draft.student.id),
					name: draft.student.full_name,
					netId: draft.student.net_id,
					semesterName: nameOf(draft.student.semester_id),
					semesterId: draft.semesterId,
				}}
				onBack={() => setDraft(null)}
			/>
		);
	}

	return (
		<div className="home">
			<form className="home-search" onSubmit={search}>
				<h2 className="home-search-heading">Find a student</h2>
				<label className="visually-hidden" htmlFor="home-search-input">
					Search by student name or Net ID
				</label>
				<div className="student-search-field">
					<input
						id="home-search-input"
						className="home-search-input"
						type="search"
						value={query}
						onChange={(event) => {
							setQuery(event.target.value);
							setSelection(null);
						}}
						placeholder="Student name or Net ID"
						maxLength={100}
						autoComplete="off"
					/>
					{showSuggestions && (
						<ul className="student-suggestions" aria-label="Matching students">
							{students.map((student) => (
								<li key={student.id}>
									<button type="button" onClick={() => setSelection({ loaded, id: String(student.id) })}>
										<strong>{student.full_name}</strong> ({student.net_id}) — {nameOf(student.semester_id)}, lecture {student.lecture_section}{student.lab_section === null ? "" : `, lab ${student.lab_section}`}
									</button>
								</li>
							))}
						</ul>
					)}
				</div>
				<button className="btn home-search-button" type="submit" disabled={busy}>
					{busy ? "Searching..." : "Search"}
				</button>
			</form>

			{error && (
				<p className="error search-message" role="alert">
					{error}
				</p>
			)}

			{!busy && loaded !== null && !loaded.error && query.trim() === loaded.term &&
				(loaded.term === "" || resultCount === 0 || selectedStudentId !== "") && (
				<section className="search-results" aria-live="polite">
					<h3>
						{selectedStudentId
							? "Selected student"
							: resultCount === 0
							? "No results found"
							: loaded.term === ""
								? `${loaded.semesterId === null ? "All students" : `Students in ${nameOf(loaded.semesterId)}`} (${resultCount})`
								: resultCount === RESULT_LIMIT
									? `Showing up to ${RESULT_LIMIT} results`
									: `${resultCount} result${resultCount === 1 ? "" : "s"}`}
					</h3>

					{resultCount > 0 && (
						<ul className="result-list">
							{visibleStudents.map((student) => (
								<StudentSearchResult
									key={`${student.id}-${student.net_id}-${semesterId ?? "all"}`}
									student={student}
									semesterName={nameOf(student.semester_id)}
									showSemester={loaded.semesterId === null}
									semesterId={semesterId}
									sectionStaff={loaded.sectionStaff}
									selected={String(student.id) === selectedStudentId}
									onSelect={() => setSelection(selectedStudentId === String(student.id) ? null : { loaded, id: String(student.id) })}
									onAdd={(page) => setDraft({ page, student, semesterId })}
									onStudentSaved={(updatedStudent) => {
										const updated = { ...loaded, students: sortStudents(loaded.students.map((row) => row.id === updatedStudent.id ? updatedStudent : row)) };
										setLoaded(updated);
										setSelection({ loaded: updated, id: String(updatedStudent.id) });
									}}
								/>
							))}
						</ul>
					)}
				</section>
			)}
		</div>
	);
}
