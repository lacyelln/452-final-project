import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { Semester } from "../lib/semester";
import type { ActionType } from "../lib/action";
import { readAll } from "../lib/readAll";
import { supabase } from "../lib/supabase";
import { externalUrl, formatDate } from "../lib/format";
import ActionCard from "./ActionCard";
import DraftPage from "./DraftPage";
import EditStudent, { type StudentResult } from "./EditStudent";
import ActionSummaryCard from "./ActionSummaryCard";
import AuthorLine from "./AuthorLine";
import EditHistory from "./EditHistory";
import EntryDetails from "./EntryDetails";
import EntryCard from "./EntryCard";
import HoverTip from "./HoverTip";
import PopupDialog from "./PopupDialog";
import { usePreferences } from "../lib/preferencesContext";
import { loadStudentHistory, type History, type HistoryEntry } from "../lib/studentHistory";

const RESULT_LIMIT = 50; // students per page, and the most the as-you-type dropdown lists

// Alphabetical by full name (ignoring case); the same name in several semesters lists the newest first.
function sortStudents(students: StudentResult[]): StudentResult[] {
	return [...students].sort(
		(a, b) =>
			a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" }) || b.semester_id - a.semester_id,
	);
}

// Every matching student for the chosen semester (or every semester when semester is null). An
// empty term lists everyone; otherwise it matches the term as a name or as a Net ID. All through
// read_students, a page at a time so a long list isn't cut off by the API's row cap.
async function fetchStudents(
	term: string,
	semester: number | null,
): Promise<{ students: StudentResult[]; error: string | null }> {
	const scope = semester === null ? {} : { p_semester_id: semester };
	const read = (filter: object) =>
		readAll<StudentResult>((from, to) => supabase.rpc("read_students", { ...scope, ...filter }).range(from, to));

	try {
		if (!term) return { students: sortStudents(await read({})), error: null };

		const [byName, byNetId] = await Promise.all([read({ p_full_name: term }), read({ p_net_id: term })]);
		const students = new Map<number, StudentResult>();
		for (const student of [...byName, ...byNetId]) students.set(student.id, student);
		return { students: sortStudents([...students.values()]), error: null };
	} catch (error) {
		return { students: [], error: error instanceof Error ? error.message : "Unable to load students." };
	}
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

const COLLAPSE_MS = 600; // matches the .reveal transitions in index.css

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
	const [open, setOpen] = useState(selected); // the details drop down (a student picked from the suggestions starts open)
	const [wide, setWide] = useState(selected); // grid view: spans the row. Set at once on open, but only after the panel has closed on collapse
	const [lockWidth, setLockWidth] = useState<number | null>(null);
	const itemRef = useRef<HTMLLIElement>(null);
	const beforeRect = useRef<DOMRect | null>(null);
	const [everOpened, setEverOpened] = useState(selected); // the details load and build on first open, then stay so they can animate shut
	const { viewMode } = usePreferences();
	const [view, setView] = useState<"split" | "timeline">("split"); // entries and actions side by side in lists, or mixed on one timeline
	const [history, setHistory] = useState<History | null>(null);
	const [historyError, setHistoryError] = useState<string | null>(null);
	const [retryKey, setRetryKey] = useState(0);
	const [activeDialog, setActiveDialog] = useState<{ id: number; type: "entry" | "action" } | null>(null);
	const [historyOf, setHistoryOf] = useState<{ kind: "entry" | "action"; id: number } | null>(null); // the record whose edit history is open
	const panelId = `student-details-${student.id}`;
	const [unresolveEntry, setUnresolveEntry] = useState<{ id: number; assignment: string } | null>(null);
	const [unresolveNote, setUnresolveNote] = useState("");
	const [unresolving, setUnresolving] = useState(false);
	const [unresolveError, setUnresolveError] = useState<string | null>(null);
	const [editingStudent, setEditingStudent] = useState(false);
	const details = showSemester ? semesterName : "";

	// Grid column spans can't transition, so animate the card from its old box to its new one.
	useLayoutEffect(() => {
		const item = itemRef.current;
		const before = beforeRect.current;
		beforeRect.current = null;
		if (!item || !before || viewMode !== "grid") return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const after = item.getBoundingClientRect();
		const animation = item.animate(
			[
				{ width: `${before.width}px`, overflow: "hidden", transform: `translate(${before.left - after.left}px, ${before.top - after.top}px)` },
				{ width: `${after.width}px`, overflow: "hidden", transform: "none" },
			],
			{ duration: COLLAPSE_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
		);
		return () => animation.cancel();
	}, [wide, viewMode]);

	useEffect(() => {
		if (!everOpened) return;
		let cancelled = false;
		loadStudentHistory(student.net_id, semesterId).then(
			(result) => { if (!cancelled) setHistory(result); },
			(error: unknown) => {
				if (!cancelled) setHistoryError(error instanceof Error ? error.message : "Unable to load.");
			},
		);
		return () => { cancelled = true; };
	}, [everOpened, student.net_id, semesterId, retryKey]);

	function toggle() {
		setEverOpened(true);
		const rect = itemRef.current?.getBoundingClientRect() ?? null;
		beforeRect.current = rect;
		setWide(!open);
		if (open && rect && viewMode === "grid") { // closing: keep the contents at the wide layout while the card narrows
			setLockWidth(rect.width);
			window.setTimeout(() => setLockWidth(null), COLLAPSE_MS);
		}
		setOpen(!open);
	}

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

	// The buttons for one entry (View entry, View history, Act or Unresolve): on the right of its row,
	// or along the bottom of its card.
	const entryButtons = (entry: HistoryEntry) => (
		<>
			<button type="button" className="btn btn-secondary btn-small" aria-label={`View AI entry for ${entry.assignment}`} aria-haspopup="dialog" aria-expanded={activeDialog?.id === entry.id && activeDialog.type === "entry"} aria-controls={activeDialog?.id === entry.id && activeDialog.type === "entry" ? `entry-details-${entry.id}` : undefined} onClick={() => setActiveDialog({ id: entry.id, type: "entry" })}>View entry</button>
			{entry.updated_at && <button type="button" className="btn btn-secondary btn-small" aria-label={`View edit history for ${entry.assignment}`} onClick={() => setHistoryOf({ kind: "entry", id: entry.id })}>View history</button>}
			{entry.resolved ? (
				<button type="button" className="btn btn-secondary btn-small" aria-label={`Unresolve ${entry.assignment}`} aria-haspopup="dialog" onClick={() => {
					setUnresolveNote("");
					setUnresolveError(null);
					setUnresolveEntry({ id: entry.id, assignment: entry.assignment });
				}}>Unresolve</button>
			) : (
				<button type="button" className="btn btn-secondary btn-small" aria-label={`Act on ${entry.assignment}`} aria-haspopup="dialog" aria-expanded={activeDialog?.id === entry.id && activeDialog.type === "action"} aria-controls={activeDialog?.id === entry.id && activeDialog.type === "action" ? `action-card-${entry.id}` : undefined} onClick={() => setActiveDialog({ id: entry.id, type: "action" })}>Act</button>
			)}
		</>
	);

	// The popups an entry's buttons open.
	const entryDialogs = (entry: HistoryEntry, entrySemester: string) => history && (
		<>
			{activeDialog?.id === entry.id && activeDialog.type === "action" && <ActionCard id={entry.id} assignment={entry.assignment} resolved={entry.resolved} onResolve={(value) => setEntryResolved(entry.id, value)} onSave={saveAction} onClose={() => setActiveDialog(null)} />}
			{activeDialog?.id === entry.id && activeDialog.type === "entry" && <EntryDetails entry={entry} studentName={student.full_name} netId={student.net_id} semesterName={entrySemester} author={history.staffNames.get(entry.entered_by) ?? "Unknown staff"} updatedBy={entry.updated_by === null ? null : (history.staffNames.get(entry.updated_by) ?? "Unknown staff")} onViewHistory={() => { setActiveDialog(null); setHistoryOf({ kind: "entry", id: entry.id }); }} onClose={() => setActiveDialog(null)} />}
		</>
	);

	return (
		<li ref={itemRef} className={wide ? "search-result wide" : "search-result"}>
			<div className="student-result-top clickable" onClick={toggle}>
				<div className="student-result-info">
					<span className="student-name-row">
						<button type="button" className="student-name-button" aria-expanded={selected} onClick={(event) => { event.stopPropagation(); onSelect(); }}>{student.full_name}</button>
						{student.online && (
							<svg className="online-icon" role="img" aria-label="Online student" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
								<title>Online student</title>
								<rect x="3" y="4" width="18" height="12" rx="2" />
								<path d="M8 20h8M12 16v4" />
							</svg>
						)}
					</span>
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
					className="btn btn-secondary btn-small ta-toggle"
					aria-expanded={open}
					aria-controls={panelId}
					aria-label={`${open ? "See less" : "See more"} about ${student.full_name}, ${student.net_id}`}
				>
					{open ? "See less" : "See more"} <span aria-hidden="true" className="ta-chevron">▾</span>
				</button>
				{selected && (
					<div className="student-result-actions" onClick={(event) => event.stopPropagation()}>
						<button type="button" className="btn btn-secondary btn-small" aria-haspopup="dialog" onClick={() => setEditingStudent(true)}>Edit student</button>
						<button type="button" className="btn btn-secondary btn-small" disabled title="Deleting students is not available yet">Delete student</button>
					</div>
				)}
			</div>
			<div id={panelId} className={open ? "reveal open" : "reveal"} inert={!open}>
			<div className="reveal-inner" style={lockWidth === null ? undefined : { width: lockWidth - 40 }}>
			{everOpened && (
				<div className="view-toggle" role="group" aria-label="How to show entries and actions">
					<button type="button" className={view === "split" ? "active" : undefined} aria-pressed={view === "split"} onClick={() => setView("split")}>Split view</button>
					<button type="button" className={view === "timeline" ? "active" : undefined} aria-pressed={view === "timeline"} onClick={() => setView("timeline")}>Timeline</button>
				</div>
			)}
			{everOpened && (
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
			{everOpened && history && view === "timeline" && (
				<section className="student-homework">
					<h4>Timeline (oldest to newest)</h4>
					{history.entries.length + history.actions.length === 0 ? (
						<p className="muted">No entries or actions to display.</p>
					) : (
						<ul className="timeline">
							{[
								...history.entries.map((entry) => ({ kind: "entry" as const, date: entry.date, id: entry.id, entry })),
								...history.actions.map((action) => ({ kind: "action" as const, date: action.date, id: action.id, action })),
							]
								.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
								.map((item) =>
									item.kind === "entry" ? (
										<Fragment key={`entry-${item.id}`}>
											<EntryCard
												assignment={item.entry.assignment}
												date={item.entry.date}
												semester={showSemester ? history.semesterByStudent.get(item.entry.student_id) : undefined}
												submissionLink={item.entry.submission_link}
												notes={item.entry.notes}
												author={history.staffNames.get(item.entry.entered_by) ?? "Unknown staff"}
												updatedBy={item.entry.updated_by === null ? null : (history.staffNames.get(item.entry.updated_by) ?? "Unknown staff")}
												updatedAt={item.entry.updated_at}
												footer={entryButtons(item.entry)}
											/>
											{entryDialogs(item.entry, history.semesterByStudent.get(item.entry.student_id) ?? "Unknown semester")}
										</Fragment>
									) : (
										<ActionSummaryCard
											key={`action-${item.id}`}
											date={item.action.date}
											semester={showSemester ? history.semesterByStudent.get(item.action.student_id) : undefined}
											description={item.action.description}
											author={history.staffNames.get(item.action.entered_by) ?? "Unknown staff"}
											updatedBy={item.action.updated_by === null ? null : (history.staffNames.get(item.action.updated_by) ?? "Unknown staff")}
											updatedAt={item.action.updated_at}
											onViewHistory={item.action.updated_at ? () => setHistoryOf({ kind: "action", id: item.action.id }) : undefined}
										/>
									),
								)}
						</ul>
					)}
				</section>
			)}
			{everOpened && history && view === "split" && (
				<section className="student-homework">
					<h4>Homework</h4>
					{history.entries.length === 0 ? (
						<p className="muted">No AI entries to display.</p>
					) : (
						<ul className={viewMode === "grid" ? "history-list card-grid" : "homework-list"}>
							{history.entries.map((entry) => {
								const url = externalUrl(entry.submission_link);
								const entrySemester = history.semesterByStudent.get(entry.student_id) ?? "Unknown semester";
								if (viewMode === "grid") {
									return (
										<Fragment key={entry.id}>
											<EntryCard
												assignment={entry.assignment}
												date={entry.date}
												semester={showSemester ? entrySemester : undefined}
												submissionLink={entry.submission_link}
												notes={entry.notes}
												author={history.staffNames.get(entry.entered_by) ?? "Unknown staff"}
												updatedBy={entry.updated_by === null ? null : (history.staffNames.get(entry.updated_by) ?? "Unknown staff")}
												updatedAt={entry.updated_at}
												footer={entryButtons(entry)}
											/>
											{entryDialogs(entry, entrySemester)}
										</Fragment>
									);
								}
								return (
									<li key={entry.id}>
										<div className="homework-row">
											<div className="homework-info">
												<strong>{entry.assignment}</strong>
												{showSemester && <span>{entrySemester}</span>}
												{entry.updated_at && <AuthorLine writtenBy={history.staffNames.get(entry.entered_by) ?? "Unknown staff"} updatedBy={history.staffNames.get(entry.updated_by ?? -1) ?? "Unknown staff"} updatedAt={entry.updated_at} />}
											</div>
											<div className="homework-submission">
												{url ? (
													<a href={url} target="_blank" rel="noopener noreferrer">View submission<span className="visually-hidden"> for {entry.assignment} (opens in a new tab)</span></a>
												) : (
													<span>Submission link unavailable</span>
												)}
											</div>
											<div className="homework-buttons">
												{entryButtons(entry)}
											</div>
										</div>
										{entryDialogs(entry, entrySemester)}
									</li>
								);
							})}
						</ul>
					)}
				</section>
			)}
			{everOpened && history && view === "split" && (
				<section className="student-homework">
					<h4>Actions</h4>
					{history.actions.length === 0 ? (
						<p className="muted">No actions to display.</p>
					) : (
						<ul className={viewMode === "grid" ? "history-list card-grid" : "homework-list"}>
							{history.actions.map((action) => viewMode === "grid" ? (
								<ActionSummaryCard
									key={action.id}
									date={action.date}
									semester={showSemester ? history.semesterByStudent.get(action.student_id) : undefined}
									description={action.description}
									author={history.staffNames.get(action.entered_by) ?? "Unknown staff"}
									updatedBy={action.updated_by === null ? null : (history.staffNames.get(action.updated_by) ?? "Unknown staff")}
									updatedAt={action.updated_at}
									onViewHistory={action.updated_at ? () => setHistoryOf({ kind: "action", id: action.id }) : undefined}
								/>
							) : (
								<li key={action.id}>
									<div className="homework-info">
										<strong>{formatDate(action.date)}</strong>
										{showSemester && <span>{history.semesterByStudent.get(action.student_id)}</span>}
										<span>{action.description}</span>
										{action.updated_at && <AuthorLine writtenBy={history.staffNames.get(action.entered_by) ?? "Unknown staff"} updatedBy={history.staffNames.get(action.updated_by ?? -1) ?? "Unknown staff"} updatedAt={action.updated_at} />}
										{action.updated_at && <button type="button" className="btn btn-secondary btn-small" aria-label="View edit history for this action" onClick={() => setHistoryOf({ kind: "action", id: action.id })}>View history</button>}
									</div>
								</li>
							))}
						</ul>
					)}
				</section>
			)}
			</div>
			</div>
			{historyOf && history && (() => {
				const record = historyOf.kind === "entry" ? history.entries.find((entry) => entry.id === historyOf.id) : history.actions.find((action) => action.id === historyOf.id);
				return record ? <EditHistory kind={historyOf.kind} record={record} staffNames={history.staffNames} onClose={() => setHistoryOf(null)} /> : null;
			})()}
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
	const { viewMode } = usePreferences();
	const [query, setQuery] = useState("");
	const [studentTerm, setStudentTerm] = useState(""); // the submitted student search ('' = everyone)
	const [loaded, setLoaded] = useState<Loaded | null>(null);
	const [listed, setListed] = useState(false); // Enter was pressed: list every match below the search bar
	const [pageState, setPageState] = useState({ key: "", page: 0 }); // which page of the list, for one search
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
		setListed(true);
		setPageState({ key: "", page: 0 });
		setStudentTerm(query.trim());
	}

	const semesterNames = new Map(semesters.map((semester) => [semester.id, semester.name]));
	const nameOf = (id: number) => semesterNames.get(id) ?? `Semester #${id}`;
	const students = loaded?.error ? [] : (loaded?.students ?? []);
	const resultCount = students.length;
	const selectedStudentId = selection?.loaded === loaded ? selection.id : "";
	const pageCount = Math.max(1, Math.ceil(resultCount / RESULT_LIMIT));
	const page = Math.min(pageState.key === requestKey ? pageState.page : 0, pageCount - 1);
	const visibleStudents = selectedStudentId
		? students.filter((student) => String(student.id) === selectedStudentId)
		: students.slice(page * RESULT_LIMIT, (page + 1) * RESULT_LIMIT);
	const showSuggestions =
		!busy && loaded !== null && !loaded.error && loaded.term !== "" && query.trim() === loaded.term && resultCount > 0 && selectedStudentId === "" && !listed;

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
							setListed(false);
						}}
						placeholder="Student name or Net ID"
						maxLength={100}
						autoComplete="off"
					/>
					{showSuggestions && (
						<ul className="student-suggestions" aria-label="Matching students">
							{students.slice(0, RESULT_LIMIT).map((student) => (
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
				(loaded.term === "" || resultCount === 0 || selectedStudentId !== "" || listed) && (
				<section className="search-results" aria-live="polite">
					<h3>
						{selectedStudentId
							? "Selected student"
							: resultCount === 0
							? "No results found"
							: loaded.term === ""
								? `${loaded.semesterId === null ? "All students" : `Students in ${nameOf(loaded.semesterId)}`} (${resultCount})`
								: `${resultCount} result${resultCount === 1 ? "" : "s"}`}
					</h3>

					{resultCount > 0 && (
						<ul className={viewMode === "grid" ? "result-list student-grid" : "result-list"}>
							{visibleStudents.map((student) => (
								<StudentSearchResult
									key={`${student.id}-${student.net_id}-${semesterId ?? "all"}-${String(student.id) === selectedStudentId}`} // remounts when picked, so a picked student starts open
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

					{!selectedStudentId && pageCount > 1 && (
						<nav className="pagination" aria-label="Student results pages">
							<button
								type="button"
								className="btn btn-secondary btn-small"
								disabled={page === 0}
								onClick={() => setPageState({ key: requestKey, page: page - 1 })}
							>
								Previous
							</button>
							<span>
								Page {page + 1} of {pageCount} (showing {page * RESULT_LIMIT + 1}–
								{Math.min((page + 1) * RESULT_LIMIT, resultCount)} of {resultCount})
							</span>
							<button
								type="button"
								className="btn btn-secondary btn-small"
								disabled={page >= pageCount - 1}
								onClick={() => setPageState({ key: requestKey, page: page + 1 })}
							>
								Next
							</button>
						</nav>
					)}
				</section>
			)}
		</div>
	);
}
