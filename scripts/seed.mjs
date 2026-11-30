// Adds dummy data for trying out the site: a few staff, a semester, 50 students, about 10 AI-use
// entries per student, and some actions, written by varying staff. Everything is tagged (see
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
import { SEED_EMAIL_LIKE, SEED_SEMESTER } from "./lib/seed-marker.mjs";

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
const daysAgo = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};

// --- the data ----------------------------------------------------------------
// Two lecture sections (1, 2) and eight labs (11-18), spread over the staff.
const STAFF = [
  { first: "Alice", last: "Seedson", sections: [1] },
  { first: "Brian", last: "Testwell", sections: [2] },
  { first: "Carla", last: "Dummy", sections: [11, 12] },
  { first: "Devon", last: "Sample", sections: [13, 14] },
  { first: "Elena", last: "Mockford", sections: [15, 16] },
  { first: "Felix", last: "Placeholder", sections: [17, 18] },
];

const FIRST_NAMES = ["Liam", "Olivia", "Noah", "Emma", "Oliver", "Ava", "Elijah", "Sophia", "James", "Isabella", "Lucas", "Mia", "Mason", "Amelia", "Ethan", "Harper", "Logan", "Evelyn", "Jacob", "Abigail", "Caleb", "Emily", "Owen", "Ella", "Wyatt", "Grace", "Hunter", "Chloe", "Isaac", "Lily"];
const LAST_NAMES = ["Anderson", "Bennett", "Carter", "Dawson", "Ellis", "Foster", "Garcia", "Hansen", "Ivers", "Jensen", "Keller", "Larsen", "Mitchell", "Nelson", "Olsen", "Parker", "Quinn", "Reed", "Sorensen", "Thompson", "Underwood", "Vance", "Walker", "Young", "Zimmer"];

const ASSIGNMENTS = [
  "HW 1", "HW 2", "HW 3", "HW 4", "HW 5", "HW 6", "HW 7", "HW 8",
  "Project 1", "Project 2", "Project 3", "Lab 3", "Lab 6", "Final Project",
];

const NOTES = [
  "Code closely matches AI-generated output.",
  "Identical variable naming to a known AI sample.",
  "Student admitted to using AI.",
  "Flagged by the similarity checker.",
  "Comments are written in an unusual, uniform style.",
  "Solution uses techniques not covered in class.",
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

  // ~10 entries each (8-12 different assignments), each written by a randomly chosen staff member.
  // Most links are full URLs; a few lack the https:// or aren't links, to exercise the site.
  const entries = [];
  students.forEach((student, studentIndex) => {
    for (const assignment of shuffled(ASSIGNMENTS).slice(0, int(8, 12))) {
      const roll = random();
      const path = `courses/184520/assignments/${1000 + ASSIGNMENTS.indexOf(assignment)}/submissions/${int(1000000, 9999999)}`;
      entries.push({
        studentIndex,
        assignment,
        notes: random() < 0.4 ? null : pick(NOTES),
        staffIndex: int(0, staff.length - 1),
        date: daysAgo(int(1, 100)),
        link: roll < 0.85 ? `https://www.gradescope.com/${path}` : roll < 0.95 ? `gradescope.com/${path}` : "n/a",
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
        staffIndex: int(0, staff.length - 1),
        date: daysAgo(int(1, 60)),
      });
    }
  }

  return { staff, students, entries, actions };
}

// --- run -------------------------------------------------------------------
const data = build();
const summary = `${data.staff.length} staff, 1 semester, ${data.students.length} students, ${data.entries.length} entries, ${data.actions.length} actions`;

if (process.argv.includes("--dry-run")) {
  console.log(`Dry run, nothing written. Would add: ${summary}`);
  console.log("Staff:", data.staff.map((s) => `${s.first} ${s.last} [${s.sections}]`).join("; "));
  console.log("First student:", data.students[0]);
  console.log("First entry:", data.entries[0]);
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
      "insert into public.staff (first_name, last_name, email, sections) values ($1, $2, $3, $4) returning id",
      [s.first, s.last, s.email, s.sections],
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

  // entered_by is given explicitly: there's no signed-in user here for its default to find.
  await client.query(
    `insert into public.entry (student_id, assignment, notes, entered_by, date, submission_link)
     select * from unnest($1::bigint[], $2::text[], $3::text[], $4::bigint[], $5::date[], $6::text[])`,
    [
      data.entries.map((e) => studentIds[e.studentIndex]),
      data.entries.map((e) => e.assignment),
      data.entries.map((e) => e.notes),
      data.entries.map((e) => staffIds[e.staffIndex]),
      data.entries.map((e) => e.date),
      data.entries.map((e) => e.link),
    ],
  );

  await client.query(
    `insert into public.action (student_id, description, entered_by, date)
     select * from unnest($1::bigint[], $2::text[], $3::bigint[], $4::date[])`,
    [
      data.actions.map((a) => studentIds[a.studentIndex]),
      data.actions.map((a) => a.description),
      data.actions.map((a) => staffIds[a.staffIndex]),
      data.actions.map((a) => a.date),
    ],
  );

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
