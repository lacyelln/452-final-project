import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { localToday } from "../lib/format";
import type { Semester } from "../lib/semester";
import { supabase } from "../lib/supabase";
import EntryPicker from "./EntryPicker";

export type DraftPageName = "entry" | "action" | "stats";

interface Props {
	page: DraftPageName;
	semesters: Semester[];
	semesterId: number | null;
	onBack: () => void;
}

export default function DraftPage({ page, semesters, semesterId, onBack }: Props) {
	const { session } = useAuth();
	const userId = session?.user.id;
	const [staffLookup, setStaffLookup] = useState<{ userId: string; name: string | null; error: string | null } | null>(null);
	const [selectedStudent, setSelectedStudent] = useState<{ id: string; semesterId: number | null } | null>(null);
	const [selectionSemester, setSelectionSemester] = useState(semesterId);
	const [pickerVersion, setPickerVersion] = useState(0);
	const [assignment, setAssignment] = useState("");
	const [submissionLink, setSubmissionLink] = useState("");
	const [notes, setNotes] = useState("");
	const [description, setDescription] = useState("");
	const [date, setDate] = useState(localToday); // the browser's local day
	const [busy, setBusy] = useState(false);
	const saving = useRef(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState<string | null>(null);
	const title = page === "entry" ? "Add AI Entry" : page === "action" ? "Add Action" : "Stats";
	const semester = semesters.find((item) => item.id === semesterId)?.name ?? "All semesters";

	useEffect(() => {
		if (!userId || page === "stats") return;
		let cancelled = false;

		async function loadStaffName(id: string) {
			try {
				const { data, error: lookupError } = await supabase
					.from("staff")
					.select("first_name, last_name")
					.eq("user_id", id)
					.eq("active", true)
					.maybeSingle();

				if (lookupError) throw new Error(lookupError.message);
				if (!data) throw new Error("No active staff record is linked to this account.");
				if (!cancelled) setStaffLookup({ userId: id, name: `${data.first_name} ${data.last_name}`, error: null });
			} catch (lookupError) {
				if (!cancelled) {
					setStaffLookup({
						userId: id,
						name: null,
						error: lookupError instanceof Error ? lookupError.message : "Unable to load staff name.",
					});
				}
			}
		}

		void loadStaffName(userId);
		return () => { cancelled = true; };
	}, [userId, page]);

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
		if (page === "entry" && (!assignment.trim() || !submissionLink.trim())) {
			setError("Enter an assignment and submission link.");
			return;
		}
		if (page === "action" && !description.trim()) {
			setError("Enter an action description.");
			return;
		}
		if (page === "stats") return;

		saving.current = true;
		setBusy(true);
		try {
			const { data, error: saveError } = page === "entry"
				? await supabase.rpc("create_entry", {
					p_student_id: Number(selectedStudent.id),
					p_assignment: assignment.trim(),
					p_submission_link: submissionLink.trim(),
					...(notes.trim() ? { p_notes: notes.trim() } : {}),
					...(date ? { p_date: date } : {}),
				})
				: await supabase.rpc("create_action", {
					p_student_id: Number(selectedStudent.id),
					p_description: description.trim(),
					...(date ? { p_date: date } : {}),
				});
			if (saveError) throw new Error(saveError.message);
			if (!data) throw new Error("The database did not return the saved record. Check before retrying.");

			setAssignment("");
			setSubmissionLink("");
			setNotes("");
			setDescription("");
			setDate(localToday());
			setSelectedStudent(null);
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
			{page === "stats" ? (
				<>
					<p className="notice">Draft preview only. Statistics are not calculated yet.</p>
					<div className="draft-stats">
						<section>
							<h3>Student AI use</h3>
							<p className="muted">Student statistics will appear here.</p>
						</section>
						<section>
							<h3>Assignment AI use</h3>
							<p className="muted">Assignment statistics will appear here.</p>
						</section>
					</div>
				</>
			) : (
				<>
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
					<form className="draft-fields" onSubmit={save} onChange={() => setSuccess(null)}>
						{page === "entry" ? (
							<>
								<label className="field">
									<span>Assignment</span>
									<input type="text" placeholder="Assignment name" value={assignment} onChange={(event) => setAssignment(event.target.value)} required disabled={busy} />
								</label>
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
						{!userId ? (
							<p className="error" role="alert">Cannot identify the signed-in account.</p>
						) : staffLookup?.userId !== userId ? (
							<p className="muted submit-author" role="status">Loading staff name...</p>
						) : staffLookup.error ? (
							<p className="error" role="alert">Could not load submitting staff member: {staffLookup.error}</p>
						) : (
							<p className="muted submit-author">Submitting as <strong>{staffLookup.name}</strong></p>
						)}
						<button type="submit" className="btn draft-save" disabled={busy}>
							{busy ? "Saving..." : page === "entry" ? "Save entry" : "Save action"}
						</button>
					</form>
					{error && <p className="error" role="alert">{error}</p>}
					{success && <p className="success" role="status">{success}</p>}
				</>
			)}
		</div>
	);
}
