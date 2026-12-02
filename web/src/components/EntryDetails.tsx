import { externalUrl, formatDate } from "../lib/format";
import type { HistoryEntry } from "../lib/studentHistory";
import PopupDialog from "./PopupDialog";

export default function EntryDetails({
	entry, studentName, netId, semesterName, author, onClose,
}: {
	entry: HistoryEntry;
	studentName: string;
	netId: string;
	semesterName: string;
	author: string;
	onClose: () => void;
}) {
	const url = externalUrl(entry.submission_link);

	return (
		<PopupDialog id={`entry-details-${entry.id}`} labelledBy={`entry-details-heading-${entry.id}`} className="entry-details" onClose={onClose}>
			<h4 id={`entry-details-heading-${entry.id}`}>AI entry for {entry.assignment}</h4>
			<dl>
				<div><dt>Student</dt><dd>{studentName} ({netId})</dd></div>
				<div><dt>Semester</dt><dd>{semesterName}</dd></div>
				<div><dt>Assignment</dt><dd>{entry.assignment}</dd></div>
				<div><dt>Submission link</dt><dd>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{entry.submission_link}<span className="visually-hidden"> (opens in a new tab)</span></a> : <>{entry.submission_link} (not a valid web link)</>}</dd></div>
				<div><dt>Notes</dt><dd className="entry-details-notes">{entry.notes || "No notes provided."}</dd></div>
				<div><dt>Date</dt><dd>{formatDate(entry.date)}</dd></div>
				<div><dt>Submitted by</dt><dd>{author}</dd></div>
			</dl>
			<button type="button" className="btn btn-secondary btn-small entry-details-close" onClick={onClose}>Close</button>
		</PopupDialog>
	);
}
