import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { supabase } from "../lib/supabase";
import { parseSectionList as parseSections } from "../lib/sections";
import { useConfirm } from "../lib/useConfirm";
import AddToggle from "./AddToggle";
import Dropdown from "./Dropdown";

type Role = "TA" | "Professor";
const ROLES: Role[] = ["TA", "Professor"];

interface StaffRow {
	id: number;
	first_name: string;
	last_name: string;
	email: string;
	sections: number[] | null;
	active: boolean;
	role: Role;
	user_id: string | null; // the linked login, once they have signed in
}

interface RpcError {
	message: string;
	code?: string;
}

interface EditForm {
	id: number;
	first_name: string;
	last_name: string;
	email: string;
	sections: string; // comma-separated
	role: Role;
}

const fullName = (row: StaffRow) => `${row.first_name} ${row.last_name}`;

// Add, edit, deactivate and delete staff through create_staff, update_staff and delete_staff
// (the list comes from read_staff, which includes deactivated staff).
export default function StaffSettings() {
	const { session } = useAuth();
	const myId = session?.user.id; // the signed-in user's login, to spot their own card
	const [version, setVersion] = useState(0); // bump to reload the list
	const [loaded, setLoaded] = useState<{ version: number; rows: StaffRow[]; error: string | null } | null>(null);
	const [add, setAdd] = useState<{ first_name: string; last_name: string; email: string; sections: string; role: Role }>({ first_name: "", last_name: "", email: "", sections: "", role: "TA" });
	const [adding, setAdding] = useState(false); // is the add box open
	const [editing, setEditing] = useState<EditForm | null>(null);
	const [working, setWorking] = useState(false);
	const [message, setMessage] = useState<string | null>(null); // an error not tied to one person (adding)
	const [rowError, setRowError] = useState<{ id: number; text: string } | null>(null); // shown inside that person's card
	const { confirm, dialog } = useConfirm();

	useEffect(() => {
		let cancelled = false;
		supabase.rpc("read_staff").then(({ data, error }) => {
			if (!cancelled) setLoaded({ version, rows: (data ?? []) as StaffRow[], error: error?.message ?? null });
		});
		return () => {
			cancelled = true;
		};
	}, [version]);

	const loading = loaded === null || loaded.version !== version;

	// Runs one rpc call; on success reloads the list. Returns the error (null if it worked).
	async function act(call: () => PromiseLike<{ error: RpcError | null }>): Promise<RpcError | null> {
		setWorking(true);
		setMessage(null);
		setRowError(null);
		const { error } = await call();
		setWorking(false);
		if (!error) setVersion((current) => current + 1);
		return error;
	}

	async function create(event: FormEvent) {
		event.preventDefault();
		const sections = parseSections(add.sections);
		if (sections === null) {
			setMessage("Sections must be whole numbers separated by commas, like 1, 12, 14.");
			return;
		}
		const error = await act(() =>
			supabase.rpc("create_staff", {
				p_first_name: add.first_name,
				p_last_name: add.last_name,
				p_email: add.email,
				...(sections.length > 0 ? { p_sections: sections } : {}),
				p_role: add.role,
			}),
		);
		if (error)
			setMessage(error.code === "23505" ? "A staff member with that email already exists." : error.message);
		else {
			setAdd({ first_name: "", last_name: "", email: "", sections: "", role: "TA" });
			setAdding(false);
		}
	}

	async function saveEdit(original: StaffRow) {
		if (!editing) return;
		const sections = parseSections(editing.sections);
		if (sections === null) {
			setRowError({ id: original.id, text: "Sections must be whole numbers separated by commas, like 1, 12, 14." });
			return;
		}
		// send only what changed (update_staff refuses a call that changes nothing)
		const changes: Record<string, unknown> = {};
		if (editing.first_name.trim() !== original.first_name) changes.p_first_name = editing.first_name;
		if (editing.last_name.trim() !== original.last_name) changes.p_last_name = editing.last_name;
		if (editing.email.trim().toLowerCase() !== original.email) changes.p_email = editing.email;
		if (sections.join(",") !== (original.sections ?? []).join(",")) changes.p_sections = sections;
		if (editing.role !== original.role) changes.p_role = editing.role;
		if (Object.keys(changes).length === 0) {
			setEditing(null);
			return;
		}
		const error = await act(() => supabase.rpc("update_staff", { p_id: original.id, ...changes }));
		if (error)
			setRowError({
				id: original.id,
				text: error.code === "23505" ? "Another staff member already has that email." : error.message,
			});
		else setEditing(null);
	}

	// Reactivating needs no confirmation; deactivating does, because it removes their login.
	async function setActive(row: StaffRow, active: boolean) {
		if (!active) {
			const ok = await confirm({
				title: `Deactivate ${fullName(row)}?`,
				message: "They lose their login, but their past entries and actions stay.",
				confirmLabel: "Deactivate",
			});
			if (!ok) return;
		}
		await changeActive(row, active);
	}

	async function changeActive(row: StaffRow, active: boolean) {
		const error = await act(() => supabase.rpc("update_staff", { p_id: row.id, p_active: active }));
		if (error) setRowError({ id: row.id, text: error.message });
	}

	async function remove(row: StaffRow) {
		const ok = await confirm({
			title: `Delete ${fullName(row)}?`,
			message: "This permanently removes them.",
			confirmLabel: "Delete",
		});
		if (!ok) return;
		const error = await act(() => supabase.rpc("delete_staff", { p_id: row.id }));
		if (!error) return;
		// Staff who wrote entries or actions can't be deleted; offer to deactivate them instead.
		if (error.code === "23503") {
			const deactivate = await confirm({
				title: `${fullName(row)} can't be deleted`,
				message:
					"They have written entries or actions, so they can't be removed. Deactivate them instead? They lose their login, but their past entries and actions stay.",
				confirmLabel: "Deactivate",
			});
			if (deactivate) await changeActive(row, false); // they just agreed, so no second prompt
			return;
		}
		setRowError({ id: row.id, text: error.message });
	}

	return (
		<section>
			<div className="settings-heading">
				<h3>Staff</h3>
				<AddToggle
					open={adding}
					label="Add a staff member"
					onToggle={() => {
						setAdding((open) => !open);
						setAdd({ first_name: "", last_name: "", email: "", sections: "", role: "TA" });
						setMessage(null);
					}}
				/>
			</div>

			{adding && (
				<form className="staff-add-box" onSubmit={create}>
					<div className="staff-add-fields">
						<input
							value={add.first_name}
							onChange={(e) => setAdd({ ...add, first_name: e.target.value })}
							placeholder="First name"
							aria-label="First name"
							autoFocus
							required
						/>
						<input
							value={add.last_name}
							onChange={(e) => setAdd({ ...add, last_name: e.target.value })}
							placeholder="Last name"
							aria-label="Last name"
							required
						/>
						<input
							type="email"
							value={add.email}
							onChange={(e) => setAdd({ ...add, email: e.target.value })}
							placeholder="Email"
							aria-label="Email"
							required
						/>
						<input
							value={add.sections}
							onChange={(e) => setAdd({ ...add, sections: e.target.value })}
							placeholder="Sections, e.g. 1, 12"
							aria-label="Sections"
						/>
						<Dropdown
							label="Role"
							options={ROLES.map((role) => ({ label: role }))}
							value={ROLES.indexOf(add.role)}
							onChange={(index) => setAdd({ ...add, role: ROLES[index] })}
						/>
					</div>
					<span className="settings-actions">
						<button className="btn btn-secondary btn-small" disabled={working}>
							Add staff
						</button>
					</span>
				</form>
			)}

			{message && (
				<p className="error" role="alert">
					{message}
				</p>
			)}
			{loaded?.error && (
				<p className="error" role="alert">
					Could not load staff: {loaded.error}
				</p>
			)}

			{loading ? (
				<p className="muted" role="status">
					Loading...
				</p>
			) : loaded.rows.length === 0 ? (
				<p className="muted">No staff yet.</p>
			) : (
				<ul className="settings-list staff-grid">
					{[...loaded.rows].sort((a, b) => Number(b.role === "Professor") - Number(a.role === "Professor")).map((row) => ( // professors first, otherwise the order read_staff gave
						<li
							key={row.id}
							className={
								[
									row.active ? "" : "inactive",
									row.role === "Professor" ? "role-professor" : "role-ta",
									editing?.id === row.id ? "editing" : "",
									row.user_id !== null && row.user_id === myId ? "me" : "",
								]
									.join(" ")
									.trim() || undefined
							}
						>
							{editing?.id === row.id ? (
								<>
									<span key="edit-fields" className="settings-edit-fields">
										<input
											value={editing.first_name}
											onChange={(e) => setEditing({ ...editing, first_name: e.target.value })}
											aria-label="First name"
										/>
										<input
											value={editing.last_name}
											onChange={(e) => setEditing({ ...editing, last_name: e.target.value })}
											aria-label="Last name"
										/>
										<input
											type="email"
											value={editing.email}
											onChange={(e) => setEditing({ ...editing, email: e.target.value })}
											aria-label="Email"
										/>
										<input
											value={editing.sections}
											onChange={(e) => setEditing({ ...editing, sections: e.target.value })}
											placeholder="Sections, e.g. 1, 12"
											aria-label="Sections"
										/>
										<Dropdown
											label="Role"
											options={ROLES.map((role) => ({ label: role }))}
											value={ROLES.indexOf(editing.role)}
											onChange={(index) => setEditing({ ...editing, role: ROLES[index] })}
										/>
									</span>
									<span key="edit-actions" className="settings-actions">
										<button
											className="btn btn-small"
											disabled={working}
											onClick={() => saveEdit(row)}
										>
											Save
										</button>
										<button
											className="btn btn-secondary btn-small"
											onClick={() => setEditing(null)}
										>
											Cancel
										</button>
									</span>
								</>
							) : (
								<>
									<span key="view-info" className="staff-info">
										<span className="staff-name">
											<strong>{fullName(row)}</strong>
											<span className={`badge role-${row.role === "Professor" ? "professor" : "ta"}`}>{row.role}</span>
											{row.user_id !== null && row.user_id === myId && <span className="badge you">You</span>}
											{!row.active && <span className="badge">Inactive</span>}
										</span>
										<span className="staff-email">{row.email}</span>
										<span className="staff-sections">
											{(row.sections ?? []).length > 0
												? `Section(s): ${(row.sections ?? []).join(", ")}`
												: "No sections"}
										</span>
									</span>
									<span key="view-actions" className="settings-actions">
										<button
											className="btn btn-secondary btn-small"
											disabled={working}
											onClick={() => {
												setMessage(null);
												setRowError(null);
												setEditing({
													id: row.id,
													first_name: row.first_name,
													last_name: row.last_name,
													email: row.email,
													sections: (row.sections ?? []).join(", "),
													role: row.role,
												});
											}}
										>
											Edit
										</button>
										<button
											className="btn btn-secondary btn-small"
											disabled={working}
											onClick={() => setActive(row, !row.active)}
										>
											{row.active ? "Deactivate" : "Reactivate"}
										</button>
										<button
											className="btn btn-danger btn-small"
											disabled={working}
											onClick={() => remove(row)}
										>
											Delete
										</button>
									</span>
								</>
							)}
							{rowError?.id === row.id && (
								<p className="error settings-row-error" role="alert">
									{rowError.text}
								</p>
							)}
						</li>
					))}
				</ul>
			)}
			{dialog}
		</section>
	);
}
