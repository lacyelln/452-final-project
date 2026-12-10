// Adds dummy data for trying out the site: a few staff, a semester, 50 students, AI-use entries
// (some assignments with a lot, some with hardly any; some students heavy users, most light), some
// actions, written by staff who write very different amounts, plus a number of edits by other
// staff so the "Last updated by" label and edit history have something to show. Everything is tagged (see
// lib/seed-marker.mjs) so `node scripts/unseed.mjs` removes exactly this and nothing else.
//
// Usage (from the repo root, in an interactive terminal):
//   npm install pg
//   node scripts/seed.mjs              # asks to confirm, then for the database password
//   node scripts/seed.mjs --dry-run    # only builds the data and prints a summary; touches no database
//
// The seeded staff can't sign in (their emails are @example.test and they have no login); sign
// in with your own staff account and the data shows up. The data is the same every run (fixed
// random seed), so two people seeding get identical results.
import { connect } from "./lib/db.mjs";
import { SEED_ASSIGNMENT_SUFFIX, SEED_EMAIL_LIKE, SEED_SEMESTER } from "./lib/seed-marker.mjs";

// --- repeatable randomness -------------------------------------------------
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = mulberry32(452);
const int = (min, max) => min + Math.floor(random() * (max - min + 1)); // inclusive
const pick = (list) => list[int(0, list.length - 1)];
const shuffled = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = int(0, i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
// Picks an index at random, favoring the larger weights.
const weightedIndex = (weights) => {
  let roll = random() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll < 0) return i;
  }
  return weights.length - 1;
};
const daysAgo = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};

// --- the data ----------------------------------------------------------------
// Two lecture sections (1, 2) and eight labs (11-18), spread over the staff.
// `weight` is how much of the entry-writing each one does (Alice a lot, Felix hardly any).
const STAFF = [
  { first: "Alice", last: "Seedson", sections: [1], weight: 30 },
  { first: "Brian", last: "Testwell", sections: [2], weight: 22, role: "Professor" },
  { first: "Carla", last: "Dummy", sections: [11, 12], weight: 18 },
  { first: "Devon", last: "Sample", sections: [13, 14], weight: 14 },
  { first: "Elena", last: "Mockford", sections: [15, 16], weight: 9 },
  { first: "Felix", last: "Placeholder", sections: [17, 18], weight: 2 },
];

const FIRST_NAMES = ["Liam", "Olivia", "Noah", "Emma", "Oliver", "Ava", "Elijah", "Sophia", "James", "Isabella", "Lucas", "Mia", "Mason", "Amelia", "Ethan", "Harper", "Logan", "Evelyn", "Jacob", "Abigail", "Caleb", "Emily", "Owen", "Ella", "Wyatt", "Grace", "Hunter", "Chloe", "Isaac", "Lily"];
const LAST_NAMES = ["Anderson", "Bennett", "Carter", "Dawson", "Ellis", "Foster", "Garcia", "Hansen", "Ivers", "Jensen", "Keller", "Larsen", "Mitchell", "Nelson", "Olsen", "Parker", "Quinn", "Reed", "Sorensen", "Thompson", "Underwood", "Vance", "Walker", "Young", "Zimmer"];

// rate: the chance an average student has an entry for it (so HW 1 gets ~2 entries and the Final
// Project ~25); due: roughly how many days ago it was due (entry dates fall in the 10 days after).
const ASSIGNMENTS = [
  { name: "HW 1", rate: 0.04, due: 100 },
  { name: "HW 2", rate: 0.07, due: 92 },
  { name: "HW 3", rate: 0.12, due: 85 },
  { name: "HW 4", rate: 0.2, due: 77 },
  { name: "HW 5", rate: 0.3, due: 68 },
  { name: "HW 6", rate: 0.38, due: 58 },
  { name: "HW 7", rate: 0.62, due: 48 },
  { name: "HW 8", rate: 0.45, due: 38 },
  { name: "Project 1", rate: 0.15, due: 80 },
  { name: "Project 2", rate: 0.52, due: 45 },
  { name: "Project 3", rate: 0.24, due: 25 },
  { name: "Lab 3", rate: 0.03, due: 70 },
  { name: "Lab 6", rate: 0.1, due: 40 },
  { name: "Final Project", rate: 0.55, due: 14 },
];

const NOTES = [
  "Code closely matches AI-generated output.",
  "Identical variable naming to a known AI sample.",
  "Student admitted to using AI.",
  "Flagged by the similarity checker.",
  "Comments are written in an unusual, uniform style.",
  "Solution uses techniques not covered in class.",
];

// Replacement notes/descriptions used when the seed script edits a record.
const EDITED_NOTES = [
  "Updated after talking with the student: they showed their own work for part of it.",
  "Added the similarity report score (78%).",
  "Corrected: only the second function was flagged, not the whole file.",
  "Professor reviewed this and asked for a follow-up meeting.",
  "Student explained the approach in office hours; leaving flagged pending review.",
];

const EDITED_ACTIONS = [
  "Met with the student; they agreed to redo the assignment.",
  "Sent a second warning email after no reply.",
  "Referred the case to the professor and the honor code office.",
  "Student responded in writing and acknowledged the policy.",
];

const ACTIONS = [
  "Met with the student to go over the AI policy.",
  "Sent a warning email.",
  "Referred the case to the professor.",
  "Reported to the honor code office.",
  "Student acknowledged the policy in writing.",
  "Follow-up meeting scheduled.",
];

function build() {
  const staff = STAFF.map((s) => ({
    ...s,
    email: `seed.${s.first}.${s.last}@example.test`.toLowerCase(),
  }));

  // 50 students with unique net IDs, spread over the lectures and labs, ~15% online
  const usedNetIds = new Set();
  const students = [];
  while (students.length < 50) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const netId = `${first[0]}${last}${int(1, 99)}`.toLowerCase();
    if (usedNetIds.has(netId)) continue;
    usedNetIds.add(netId);
    students.push({
      full_name: `${first} ${last}`,
      net_id: netId,
      lecture_section: int(1, 2),
      lab_section: int(11, 18),
      online: random() < 0.15,
    });
  }

  // Entries: each assignment has its own popularity (see ASSIGNMENTS) and each student their own
  // tendency, so most students have a few entries, a handful have many, and some have none.
  // Most links are full URLs; a few lack the https:// or aren't links, to exercise the site.
  const staffWeights = staff.map((s) => s.weight);
  const entries = [];
  students.forEach((student, studentIndex) => {
    const tendency = random() ** 2 * 3; // averages 1, but skewed: lots of low, a few high
    for (const [assignmentIndex, assignment] of ASSIGNMENTS.entries()) {
      if (random() >= Math.min(0.95, assignment.rate * tendency)) continue;
      const roll = random();
      const path = `courses/184520/assignments/${1000 + assignmentIndex}/submissions/${int(1000000, 9999999)}`;
      entries.push({
        studentIndex,
        assignment: assignment.name,
        notes: random() < 0.4 ? null : pick(NOTES),
        staffIndex: weightedIndex(staffWeights),
        date: daysAgo(Math.max(1, assignment.due - int(0, 10))),
        link: roll < 0.85 ? `https://www.gradescope.com/${path}` : roll < 0.95 ? `gradescope.com/${path}` : "n/a",
        resolved: random() < 0.2,
      });
    }
  });

  // a handful of actions (1-2 each) on 15 of the students, by varying staff
  const actions = [];
  for (const studentIndex of shuffled(students.map((_, i) => i)).slice(0, 15)) {
    for (let n = int(1, 2); n > 0; n--) {
      actions.push({
        studentIndex,
        description: pick(ACTIONS),
        staffIndex: weightedIndex(staffWeights),
        date: daysAgo(int(1, 60)),
      });
    }
  }

  // Edits, to try out "Last updated by" and View history: about 3 in 10 entries and 6 in 10 actions
  // get one to three edits, usually by someone other than the author, each a bit later than the last.
  const makeEdits = (records, editedFraction, changeFor) => {
    const edits = [];
    records.forEach((record, index) => {
      if (random() >= editedFraction) return;
      let when = new Date(`${record.date}T12:00:00Z`);
      let lastEditor = record.staffIndex;
      const start = int(0, 99); // each edit of one record uses the next replacement text, so none repeats
      for (let n = int(1, 3), step = 0; n > 0; n--, step++) {
        when = new Date(when.getTime() + int(2, 60 * 36) * 3600 * 1000); // 2 hours to 36 days later
        if (when > new Date()) break; // never in the future
        let editor = random() < 0.3 ? record.staffIndex : int(0, staff.length - 1);
        if (editor === lastEditor) editor = (editor + 1) % staff.length; // each edit is by a different person
        lastEditor = editor;
        edits.push({ index, staffIndex: editor, at: when.toISOString(), ...changeFor(start + step) });
      }
    });
    return edits;
  };
  const entryEdits = makeEdits(entries, 0.3, (version) => {
    const change = { notes: EDITED_NOTES[version % EDITED_NOTES.length] };
    if (random() < 0.25) change.resolved = true;
    if (random() < 0.2) change.dateShift = int(1, 3);
    return change;
  });
  const actionEdits = makeEdits(actions, 0.6, (version) => ({ description: EDITED_ACTIONS[version % EDITED_ACTIONS.length] }));

  return { staff, students, entries, actions, entryEdits, actionEdits };
}

// --- run -------------------------------------------------------------------
const data = build();
const summary = `${data.staff.length} staff, 1 semester, ${data.students.length} students, ${data.entries.length} entries, ${data.actions.length} actions, ${data.entryEdits.length + data.actionEdits.length} edits`;

if (process.argv.includes("--dry-run")) {
  console.log(`Dry run, nothing written. Would add: ${summary}`);
  console.log("Staff:", data.staff.map((s) => `${s.first} ${s.last} [${s.sections}]`).join("; "));
  console.log("First student:", data.students[0]);
  console.log("First entry:", data.entries[0]);
  const perAssignment = new Map();
  for (const e of data.entries) perAssignment.set(e.assignment, (perAssignment.get(e.assignment) ?? 0) + 1);
  console.log("Entries per assignment:", [...perAssignment].map(([name, n]) => `${name}=${n}`).join(", "));
  console.log("Entries per staff:", data.staff.map((s, i) => `${s.first}=${data.entries.filter((e) => e.staffIndex === i).length}`).join(", "));
  process.exit(0);
}

let client;
try {
  client = await connect(`add test data (${summary}) to`);

  await client.query("begin");

  // Refuse to add a second copy.
  const existing = await client.query(
    "select (select count(*) from public.semester where name = $1) + (select count(*) from public.staff where email like $2) as n",
    [SEED_SEMESTER, SEED_EMAIL_LIKE],
  );
  if (Number(existing.rows[0].n) > 0) {
    throw new Error("Seed data already exists. Run `node scripts/unseed.mjs` first.");
  }

  const semester = await client.query("insert into public.semester (name) values ($1) returning id", [SEED_SEMESTER]);
  const semesterId = semester.rows[0].id;

  const staffIds = [];
  for (const s of data.staff) {
    const result = await client.query(
      "insert into public.staff (first_name, last_name, email, sections, role) values ($1, $2, $3, $4, $5) returning id",
      [s.first, s.last, s.email, s.sections, s.role ?? "TA"],
    );
    staffIds.push(result.rows[0].id);
  }

  const studentRows = await client.query(
    `insert into public.student (semester_id, full_name, lecture_section, lab_section, online, net_id)
     select $1, * from unnest($2::text[], $3::bigint[], $4::bigint[], $5::boolean[], $6::text[])
     returning id, net_id`,
    [
      semesterId,
      data.students.map((s) => s.full_name),
      data.students.map((s) => s.lecture_section),
      data.students.map((s) => s.lab_section),
      data.students.map((s) => s.online),
      data.students.map((s) => s.net_id),
    ],
  );
  const studentIdByNetId = new Map(studentRows.rows.map((r) => [r.net_id, r.id]));
  const studentIds = data.students.map((s) => studentIdByNetId.get(s.net_id));

  // The assignments the entries point at, labeled so unseed.mjs can tell them from real ones.
  const assignmentRows = await client.query(
    "insert into public.assignment (name) select * from unnest($1::text[]) returning id, name",
    [ASSIGNMENTS.map((a) => a.name + SEED_ASSIGNMENT_SUFFIX)],
  );
  const assignmentIdByName = new Map(assignmentRows.rows.map((r) => [r.name, r.id]));

  // entered_by is given explicitly: there's no signed-in user here for its default to find.
  // created_at is the entry's date (at noon UTC) so the edit times below line up after it.
  // `order by ord` makes the new ids come back in the same order as data.entries.
  const entryInsert = await client.query(
    `insert into public.entry (student_id, assignment_id, notes, entered_by, date, submission_link, resolved, created_at)
     select student_id, assignment_id, notes, entered_by, date, link, resolved, (date + time '12:00') at time zone 'UTC'
     from unnest($1::bigint[], $2::bigint[], $3::text[], $4::bigint[], $5::date[], $6::text[], $7::boolean[])
       with ordinality as t(student_id, assignment_id, notes, entered_by, date, link, resolved, ord)
     order by ord
     returning id`,
    [
      data.entries.map((e) => studentIds[e.studentIndex]),
      data.entries.map((e) => assignmentIdByName.get(e.assignment + SEED_ASSIGNMENT_SUFFIX)),
      data.entries.map((e) => e.notes),
      data.entries.map((e) => staffIds[e.staffIndex]),
      data.entries.map((e) => e.date),
      data.entries.map((e) => e.link),
      data.entries.map((e) => e.resolved),
    ],
  );
  const entryIds = entryInsert.rows.map((r) => r.id);

  const actionInsert = await client.query(
    `insert into public.action (student_id, description, entered_by, date, created_at)
     select student_id, description, entered_by, date, (date + time '12:00') at time zone 'UTC'
     from unnest($1::bigint[], $2::text[], $3::bigint[], $4::date[])
       with ordinality as t(student_id, description, entered_by, date, ord)
     order by ord
     returning id`,
    [
      data.actions.map((a) => studentIds[a.studentIndex]),
      data.actions.map((a) => a.description),
      data.actions.map((a) => staffIds[a.staffIndex]),
      data.actions.map((a) => a.date),
    ],
  );
  const actionIds = actionInsert.rows.map((r) => r.id);

  // The edits, in order. A direct database connection has no signed-in user, so the edit trigger
  // (triggers.sql) keeps the updated_by/updated_at given here and files the replaced version in
  // entry_history/action_history. The date can only move later, and never into the future.
  const today = daysAgo(0);
  for (const edit of data.entryEdits) {
    await client.query(
      `update public.entry set
         notes = $2,
         resolved = resolved or $3,
         date = least(date + $4::int, $7::date),
         updated_by = $5,
         updated_at = $6
       where id = $1`,
      [entryIds[edit.index], edit.notes, edit.resolved ?? false, edit.dateShift ?? 0, staffIds[edit.staffIndex], edit.at, today],
    );
  }
  for (const edit of data.actionEdits) {
    await client.query(
      "update public.action set description = $2, updated_by = $3, updated_at = $4 where id = $1",
      [actionIds[edit.index], edit.description, staffIds[edit.staffIndex], edit.at],
    );
  }

  await client.query("commit");
  console.log(`Done. Added: ${summary}.`);
  console.log(`Semester "${SEED_SEMESTER}" now appears in the semester dropdown.`);
  console.log("Remove it all later with: node scripts/unseed.mjs");
} catch (err) {
  await client?.query("rollback").catch(() => {});
  console.error("Failed:", err.message);
  process.exitCode = 1;
} finally {
  await client?.end();
}
