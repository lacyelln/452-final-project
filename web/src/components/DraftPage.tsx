import { useEffect, useRef, useState, type FormEvent } from "react";
import { loadAssignments, type Assignment } from "../lib/assignments";
import { localToday } from "../lib/format";
import type { Semester } from "../lib/semester";
import { supabase } from "../lib/supabase";
import AssignmentPicker from "./AssignmentPicker";
import EntryPicker from "./EntryPicker";
import SubmitAuthor from "./SubmitAuthor";

export type DraftPageName = "entry" | "action";

interface Props {
	page: DraftPageName;
	semesters: Semester[];
	semesterId: number | null;
	initialStudent?: { id: string; name: string; netId: string; semesterName: string; semesterId: number | null };
	onBack: () => void;
}

export default function DraftPage({ page, semesters, semesterId, initialStudent, onBack }: Props) {
	const [selectedStudent, setSelectedStudent] = useState<{ id: string; semesterId: number | null } | null>(initialStudent ?? null);
	const [selectionSemester, setSelectionSemester] = useState(semesterId);
	const [pickerVersion, setPickerVersion] = useState(0);
	const [assignments, setAssignments] = useState<Assignment[] | null>(null); // the imported list; null while loading
	const [assignmentId, setAssignmentId] = useState<number | null>(null);
	const [assignmentVersion, setAssignmentVersion] = useState(0); // remounts the picker to clear what was typed
	const [submissionLink, setSubmissionLink] = useState("");
	const [notes, setNotes] = useState("");
	const [description, setDescription] = useState("");
	const [date, setDate] = useState(localToday); // the browser's local day
	const [busy, setBusy] = useState(false);
	const saving = useRef(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);
	const title = page === "entry" ? "Add AI Entry" : "Add AI Action";
	const semester = semesters.find((item) => item.id === semesterId)?.name ?? "All semesters";
	const showingInitialStudent = initialStudent && selectedStudent?.id === initialStudent.id &&
		selectedStudent.semesterId === initialStudent.semesterId && semesterId === initialStudent.semesterId;

	useEffect(() => {
		if (page !== "entry") return;
		let cancelled = false;
		loadAssignments().then(
			(rows) => { if (!cancelled) setAssignments(rows); },
			(loadError: unknown) => {
				if (!cancelled) {
					setAssignments([]);
					setError(`Could not load the assignment list: ${loadError instanceof Error ? loadError.message : "Please try again."}`);
				}
			},
		);
		return () => { cancelled = true; };
	}, [page]);

	if (selectionSemester !== semesterId) {
		setSelectionSemester(semesterId);
		setSelectedStudent(null);
	}

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (saving.current) return;
		setError(null);
		setSuccess(null);

		if (!selectedStudent || selectedStudent.semesterId !== semesterId) {
			setError("Search for and select a student in the current semester.");
			return;
		}
		if (page === "entry" && (assignmentId === null || !submissionLink.trim())) {
			setError("Choose an assignment from the list and provide a submission link.");
			return;
		}
		if (page === "action" && !description.trim()) {
			setError("Enter an action description.");
			return;
		}

		saving.current = true;
		setBusy(true);
		try {
			const { data, error: saveError } = page === "entry"
				? await supabase.rpc("create_entry", {
					p_student_id: Number(selectedStudent.id),
					p_assignment_id: assignmentId,
					p_submission_link: submissionLink.trim(),
					...(notes.trim() ? { p_notes: notes.trim() } : {}),
					...(date ? { p_date: date } : {}),
				})
				: await supabase.rpc("create_action", {
					p_student_id: Number(selectedStudent.id),
					p_description: description.trim(),
					...(date ? { p_date: date } : {}),
				});
			if (saveError) {
				if (page === "entry" && saveError.code === "23505" &&
					(saveError.message.includes("entry_student_assignment_id_unique_idx") || saveError.message.includes("entry_student_assignment_unique_idx") || saveError.message.includes("entry_student_assignment_key_unique_idx"))) {
					setError("duplicate-entry");
					return;
				}
				throw new Error(saveError.message);
			}
			if (!data) throw new Error("The database did not return the saved record. Check before retrying.");

			setAssignmentId(null);
			setAssignmentVersion((version) => version + 1);
			setSubmissionLink("");
			setNotes("");
			setDescription("");
			setDate(localToday());
			if (!showingInitialStudent) setSelectedStudent(null);
			setPickerVersion((version) => version + 1);
			setSuccess(page === "entry" ? "AI entry saved successfully." : "Action saved successfully.");
		} catch (saveError) {
			setError(`Could not confirm the save: ${saveError instanceof Error ? saveError.message : "Please check before retrying."}`);
		} finally {
			saving.current = false;
			setBusy(false);
		}
	}

	return (
		<div className="draft-page">
			<button type="button" className="btn btn-secondary btn-small draft-back" onClick={onBack} disabled={busy}>
				Back to Home
			</button>
			<header>
				<h2>{title}</h2>
				<p className="muted">Semester: {semester}</p>
			</header>
			{showingInitialStudent ? (
				<p className="draft-student">Student: <strong>{initialStudent.name}</strong> ({initialStudent.netId}) · {initialStudent.semesterName}</p>
			) : (
				<EntryPicker
					key={`${semesterId ?? "all"}-${pickerVersion}`}
					needsEntry={false}
					semesterId={semesterId}
					disabled={busy}
					onSelect={(id) => {
						setSelectedStudent(id ? { id, semesterId } : null);
						setSuccess(null);
					}}
				/>
			)}
			<form className="draft-fields" onSubmit={save} onChange={() => setSuccess(null)}>
				{page === "entry" ? (
					<>
						<div className="field">
							<span>Assignment</span>
							{assignments === null ? (
								<p className="muted" role="status">Loading assignments...</p>
							) : (
								<AssignmentPicker key={assignmentVersion} assignments={assignments} valueId={assignmentId} onChange={setAssignmentId} disabled={busy} />
							)}
							{assignments?.length === 0 && <small className="muted">No assignments yet. Import them in Settings → Import assignments.</small>}
						</div>
						<label className="field">
							<span>Submission link</span>
							<input type="url" placeholder="https://" value={submissionLink} onChange={(event) => setSubmissionLink(event.target.value)} required disabled={busy} />
						</label>
						<label className="field">
							<span>Notes (optional)</span>
							<textarea placeholder="Details about the AI-use entry" rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} disabled={busy} />
						</label>
					</>
				) : (
					<label className="field">
						<span>Action description</span>
						<textarea placeholder="Describe the action taken" rows={4} value={description} onChange={(event) => setDescription(event.target.value)} required disabled={busy} />
					</label>
				)}
				<label className="field">
					<span>Date</span>
					<input type="date" value={date} onChange={(event) => setDate(event.target.value)} disabled={busy} />
				</label>
				<SubmitAuthor />
				<button type="submit" className="btn draft-save" disabled={busy}>
					{busy ? "Saving..." : page === "entry" ? "Save entry" : "Save action"}
				</button>
			</form>
			{error && (
				<p className="error" role="alert">
					{error === "duplicate-entry" ? (
						<>This student already has an entry for this assignment.<br />This AI entry was not saved.</>
					) : error}
				</p>
			)}
			{success && <p className="success" role="status">{success}</p>}
		</div>
	);
}
