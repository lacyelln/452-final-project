import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import PopupDialog from "./PopupDialog";

export interface StudentResult {
	id: number;
	semester_id: number;
	full_name: string;
	lecture_section: number;
	lab_section: number | null;
	net_id: string;
	online: boolean;
}

export default function EditStudent({ student, semesterName, onSaved, onClose }: {
	student: StudentResult;
	semesterName: string;
	onSaved: (student: StudentResult) => void;
	onClose: () => void;
}) {
	const [name, setName] = useState(student.full_name);
	const [netId, setNetId] = useState(student.net_id);
	const [lecture, setLecture] = useState(String(student.lecture_section));
	const [lab, setLab] = useState(student.lab_section === null ? "" : String(student.lab_section));
	const [online, setOnline] = useState(student.online);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (saving) return;
		const fullName = name.trim();
		const normalizedNetId = netId.trim().toLowerCase();
		const lectureNumber = Number(lecture.trim());
		const labNumber = lab.trim() ? Number(lab.trim()) : null;
		if (!fullName || !normalizedNetId) {
			setError("Name and Net ID are required.");
			return;
		}
		if (!Number.isSafeInteger(lectureNumber) || lectureNumber < 1 ||
			(labNumber !== null && (!Number.isSafeInteger(labNumber) || labNumber < 1))) {
			setError("Sections must be positive whole numbers.");
			return;
		}
		setSaving(true);
		setError(null);
		try {
			const { error: saveError } = await supabase.rpc("update_student", {
				p_id: student.id,
				p_full_name: fullName,
				p_net_id: normalizedNetId,
				p_lecture_section: lectureNumber,
				p_online: online,
				...(labNumber !== null ? { p_lab_section: labNumber } : student.lab_section !== null ? { p_clear_lab_section: true } : {}),
			});
			if (saveError) throw new Error(saveError.message);
			onSaved({ ...student, full_name: fullName, net_id: normalizedNetId, lecture_section: lectureNumber, lab_section: labNumber, online });
		} catch (saveError) {
			setError(saveError instanceof Error ? saveError.message : "Unable to update student.");
			setSaving(false);
		}
	}

	return (
		<PopupDialog id={`edit-student-${student.id}`} labelledBy={`edit-student-heading-${student.id}`} className="action-card" onClose={() => { if (!saving) onClose(); }}>
			<h4 id={`edit-student-heading-${student.id}`}>Edit student</h4>
			<p>Editing the student record for {semesterName}.</p>
			<form className="edit-student-form" onSubmit={(event) => void save(event)}>
				<label className="field">
					<span>Name</span>
					<input type="text" value={name} onChange={(event) => setName(event.target.value)} required disabled={saving} />
				</label>
				<label className="field">
					<span>Net ID</span>
					<input type="text" value={netId} onChange={(event) => setNetId(event.target.value)} required disabled={saving} />
				</label>
				<label className="field">
					<span>Lecture section</span>
					<input type="number" min="1" step="1" value={lecture} onChange={(event) => setLecture(event.target.value)} required disabled={saving} />
				</label>
				<label className="field">
					<span>Lab section (optional)</span>
					<input type="number" min="1" step="1" value={lab} onChange={(event) => setLab(event.target.value)} disabled={saving} />
				</label>
				<label className="action-resolved">
					<input type="checkbox" checked={online} onChange={(event) => setOnline(event.target.checked)} disabled={saving} /> Online
				</label>
				{error && <p className="error" role="alert">Could not save: {error}</p>}
				<div className="action-card-buttons">
					<button type="button" className="btn btn-secondary btn-small" disabled={saving} onClick={onClose}>Cancel</button>
					<button type="submit" className="btn btn-small" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
				</div>
			</form>
		</PopupDialog>
	);
}
