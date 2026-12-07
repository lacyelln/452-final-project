import { useState } from "react";
import { ACTION_TYPES, type ActionType } from "../lib/action";
import PopupDialog from "./PopupDialog";
import SubmitAuthor from "./SubmitAuthor";

export default function ActionCard({ id, assignment, resolved, onResolve, onSave, onClose }: {
	id: number;
	assignment: string;
	resolved: boolean;
	onResolve: (resolved: boolean) => Promise<void>;
	onSave: (actionType: ActionType, description: string) => Promise<void>;
	onClose: () => void;
}) {
	const [action, setAction] = useState<ActionType | "">("");
	const [otherAction, setOtherAction] = useState("");
	const [notes, setNotes] = useState("");
	const [resolveChecked, setResolveChecked] = useState(resolved);
	const [confirming, setConfirming] = useState(false);
	const [saving, setSaving] = useState(false);
	const [actionSaved, setActionSaved] = useState(false); // so a retry after a failed resolve doesn't record the action twice
	const [saveError, setSaveError] = useState<string | null>(null);
	const selectedAction = ACTION_TYPES.find((option) => option.value === action);
	const actionText = action === "other" ? otherAction.trim() : selectedAction?.label ?? "";
	const resolvingNow = resolveChecked && !resolved;

	async function saveAndClose() {
		setConfirming(false);
		setSaving(true);
		setSaveError(null);
		const description = `${assignment}: ${actionText}${notes.trim() ? ` — ${notes.trim()}` : ""}`;
		try {
			if (action && actionText && !actionSaved) {
				await onSave(action, description);
				setActionSaved(true);
			}
			if (resolveChecked !== resolved) await onResolve(resolveChecked);
			onClose();
		} catch (error) {
			setSaveError(error instanceof Error ? error.message : "Unable to save.");
			setSaving(false);
		}
	}

	return (
		<PopupDialog id={`action-card-${id}`} labelledBy={`action-card-heading-${id}`} className="action-card" onClose={confirming ? () => setConfirming(false) : onClose}>
			<h4 id={`action-card-heading-${id}`}>Action for {assignment}</h4>
			<p className="notice">Nothing is saved until you press Save and close.</p>
			<label className="field">
				<span>Choose an action</span>
				<select value={action} onChange={(event) => {
					const value = event.target.value;
					setAction(ACTION_TYPES.find((option) => option.value === value)?.value ?? "");
				}}>
					<option value="">Choose an action...</option>
					{ACTION_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
				</select>
			</label>
			{action === "other" && (
				<label className="field">
					<span>Other action</span>
					<input type="text" placeholder="Describe the action" value={otherAction} onChange={(event) => setOtherAction(event.target.value)} />
				</label>
			)}
			<label className="field">
				<span>Notes</span>
				<textarea rows={4} placeholder="Add notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
			</label>
			{saveError && <p className="error" role="alert">Could not save: {saveError}</p>}
			<div className="action-card-footer">
				<div className="action-card-details">
					<label className="action-resolved">
						<input type="checkbox" checked={resolveChecked} disabled={saving} onChange={(event) => setResolveChecked(event.target.checked)} /> Resolve
					</label>
					<SubmitAuthor label="Submitted by" />
				</div>
				<div className="action-card-buttons">
					<button type="button" className="btn btn-secondary btn-small" onClick={onClose}>Close</button>
					<button
						type="button"
						className="btn btn-small"
						disabled={saving || ((!action || !actionText) && resolveChecked === resolved)}
						onClick={() => (resolvingNow ? setConfirming(true) : void saveAndClose())}
					>Save and close</button>
				</div>
			</div>
			{confirming && (
				<PopupDialog id={`resolve-confirm-${id}`} labelledBy={`resolve-confirm-heading-${id}`} className="action-card" onClose={() => setConfirming(false)}>
					<h4 id={`resolve-confirm-heading-${id}`}>Do you mean to resolve this event?</h4>
					<p>{assignment} will be marked resolved.</p>
					<div className="action-card-buttons">
						<button type="button" className="btn btn-secondary btn-small" onClick={() => setConfirming(false)}>No, go back</button>
						<button type="button" className="btn btn-small" onClick={() => void saveAndClose()}>Yes, resolve</button>
					</div>
				</PopupDialog>
			)}
		</PopupDialog>
	);
}
