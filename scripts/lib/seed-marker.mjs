// How seeded data is recognized, shared by seed.mjs (adds it) and unseed.mjs (removes it), so
// the two can never disagree about what counts as seed data:
//   * one semester with this exact name (every seeded student belongs to it),
//   * staff whose email matches this pattern (example.test is a reserved, never-real domain).
//   * assignments whose name ends with this suffix (entries must point at a real assignment, and a
//     plain "Project 1" could be a real one imported from Canvas, so seeded ones are labeled).
// Entries and actions need no marker: they're deleted with their seeded students / staff.
export const SEED_SEMESTER = "Seed Data (safe to delete)";
export const SEED_EMAIL_LIKE = "seed.%@example.test";
export const SEED_ASSIGNMENT_SUFFIX = " (seed)";
export const SEED_ASSIGNMENT_LIKE = "% (seed)";
