// Removes everything `node scripts/seed.mjs` added, and nothing else. Seed data is recognized by
// lib/seed-marker.mjs: the seed semester (and so its students, and their entries and actions) and
// the seed staff. Anything real is left alone.
//
// Usage (from the repo root, in an interactive terminal):
//   node scripts/unseed.mjs      # asks to confirm, then for the database password
import { connect } from "./lib/db.mjs";
import { SEED_ASSIGNMENT_LIKE, SEED_EMAIL_LIKE, SEED_SEMESTER } from "./lib/seed-marker.mjs";

let client;
try {
  client = await connect("delete the seeded test data from");

  await client.query("begin");

  // Order matters. entry/action.entered_by use `on delete restrict`, so the seed staff can only be
  // deleted once nothing refers to them, and a semester can only be deleted once it has no students.
  const seedStaff = "(select id from public.staff where email like $1)";
  // Edit history rows block deleting the staff who wrote or changed them (on delete restrict), and
  // normally disappear with their entry/action. Deleting any that name seed staff first makes
  // sure of it, even for a real entry that a seeded account somehow edited.
  const entryHistory = await client.query(
    `delete from public.entry_history where changed_by in ${seedStaff} or written_by in ${seedStaff}`, [SEED_EMAIL_LIKE]);
  const actionHistory = await client.query(
    `delete from public.action_history where changed_by in ${seedStaff} or written_by in ${seedStaff}`, [SEED_EMAIL_LIKE]);
  const entriesByStaff = await client.query(`delete from public.entry where entered_by in ${seedStaff}`, [SEED_EMAIL_LIKE]);
  const actionsByStaff = await client.query(`delete from public.action where entered_by in ${seedStaff}`, [SEED_EMAIL_LIKE]);
  // Deleting the students also deletes their entries and actions (cascade), whoever wrote them.
  const students = await client.query(
    "delete from public.student where semester_id in (select id from public.semester where name = $1)",
    [SEED_SEMESTER],
  );
  const semesters = await client.query("delete from public.semester where name = $1", [SEED_SEMESTER]);
  const staff = await client.query("delete from public.staff where email like $1", [SEED_EMAIL_LIKE]);
  // The seeded assignments, once no entry points at them (entries.assignment_id is `restrict`).
  const assignments = await client.query("delete from public.assignment where name like $1", [SEED_ASSIGNMENT_LIKE]);

  await client.query("commit");

  if (students.rowCount + semesters.rowCount + staff.rowCount + assignments.rowCount === 0) {
    console.log("No seed data found. Nothing was deleted.");
  } else {
    console.log(
      `Done. Deleted ${staff.rowCount} staff, ${semesters.rowCount} semester, ${students.rowCount} students ` +
        `(their entries and actions went with them), plus ${entriesByStaff.rowCount} entries and ` +
        `${actionsByStaff.rowCount} actions the seed staff had written on other students, and ` +
        `${entryHistory.rowCount + actionHistory.rowCount} rows of edit history, and ${assignments.rowCount} seeded assignments.`,
    );
  }
} catch (err) {
  await client?.query("rollback").catch(() => {});
  console.error("Failed:", err.message);
  process.exitCode = 1;
} finally {
  await client?.end();
}
