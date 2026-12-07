export const ACTION_TYPES = [
	{ value: "student talked with a TA", label: "Student talked with a TA" },
	{ value: "student talked with a professor", label: "Student talked with a professor" },
	{ value: "other", label: "Other" },
] as const;

export type ActionType = (typeof ACTION_TYPES)[number]["value"];
