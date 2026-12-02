import { useState } from "react";
import PopupDialog from "./PopupDialog";
import SubmitAuthor from "./SubmitAuthor";

export default function ActionCard({ id, assignment, onClose }: { id: number; assignment: string; onClose: () => void }) {
	const [action, setAction] = useState("");
	return (
		<PopupDialog id={`action-card-${id}`} labelledBy={`action-card-heading-${id}`} className="action-card" onClose={onClose}>
			<h4 id={`action-card-heading-${id}`}>Action for {assignment}</h4>
			<p className="notice">Draft only: nothing will be saved. Closing discards changes.</p>
			<label className="field">
				<span>Choose an action</span>
				<select value={action} onChange={(event) => setAction(event.target.value)}>
					<option value="">Choose an action...</option>
					<option value="action-1">Action 1</option>
					<option value="action-2">Action 2</option>
					<option value="action-3">Action 3</option>
					<option value="other">Other</option>
				</select>
			</label>
			{action === "other" && (
				<label className="field">
					<span>Other action</span>
					<input type="text" placeholder="Describe the action" />
				</label>
			)}
			<label className="field">
				<span>Notes</span>
				<textarea rows={4} placeholder="Add notes" />
			</label>
			<div className="action-card-footer">
				<div className="action-card-details">
					<label className="action-resolved"><input type="checkbox" /> Resolve</label>
					<SubmitAuthor label="Submitted by" />
				</div>
				<div className="action-card-buttons">
					<button type="button" className="btn btn-secondary btn-small" onClick={onClose}>Close</button>
					<button type="button" className="btn btn-small" disabled>Save and close</button>
				</div>
			</div>
		</PopupDialog>
	);
}
