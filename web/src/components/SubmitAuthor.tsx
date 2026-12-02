import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { supabase } from "../lib/supabase";

export default function SubmitAuthor({ label = "Submitting as" }: { label?: string }) {
	const { session } = useAuth();
	const userId = session?.user.id;
	const [staffLookup, setStaffLookup] = useState<{ userId: string; name: string | null; error: string | null } | null>(null);

	useEffect(() => {
		if (!userId) return;
		let cancelled = false;

		async function loadStaffName(id: string) {
			try {
				const { data, error } = await supabase
					.from("staff")
					.select("first_name, last_name")
					.eq("user_id", id)
					.eq("active", true)
					.maybeSingle();
				if (error) throw new Error(error.message);
				if (!data) throw new Error("No active staff record is linked to this account.");
				if (!cancelled) setStaffLookup({ userId: id, name: `${data.first_name} ${data.last_name}`, error: null });
			} catch (error) {
				if (!cancelled) {
					setStaffLookup({
						userId: id,
						name: null,
						error: error instanceof Error ? error.message : "Unable to load staff name.",
					});
				}
			}
		}

		void loadStaffName(userId);
		return () => { cancelled = true; };
	}, [userId]);

	if (!userId) return <p className="error" role="alert">Cannot identify the signed-in account.</p>;
	if (staffLookup?.userId !== userId) return <p className="muted submit-author" role="status">Loading staff name...</p>;
	if (staffLookup.error) return <p className="error" role="alert">Could not load submitting staff member: {staffLookup.error}</p>;
	return <p className="muted submit-author">{label} <strong>{staffLookup.name}</strong></p>;
}
