# Database

Postgres schema for the Supabase project.
![ERD](../docs/erd.webp)

## Files and run order

Run these **in this order**. Each depends on the one before it.

1. `schema.sql`: tables, indexes, and turning on RLS. Needs nothing.
2. `functions.sql`: `is_active_staff()`, the helper the policies use. Needs the tables.
3. `hooks.sql`: `reject_unlisted_signup`, the function behind the Supabase Auth sign-up hook. Needs the tables.
4. `triggers.sql`: the triggers that link a new login to its staff row and remove the login when staff are deactivated or deleted. Needs the tables.
5. `policies.sql`: the RLS policies that let active staff use the tables. Needs `is_active_staff()`.
6. `rpc/*.sql`: the API functions the app calls with `supabase.rpc(...)`, one file per operation. Need the tables and policies; independent of each other.

A **hook** is a function the Supabase Auth service calls at a set point in its own flow. A **trigger** is a function Postgres runs automatically when a row in a table is inserted, updated or deleted.

Why this order: everything refers to the tables, and the policies call `is_active_staff()`. Running them out of order fails with "relation/function does not exist". `hooks.sql` and `triggers.sql` only need the tables, so they can swap places with each other.

Each file is wrapped in its own transaction, so a failure rolls back only that file.

## Edit history

Entries and actions keep `entered_by` (the original author) forever. When one is edited, a trigger in `triggers.sql` stamps `updated_by`/`updated_at` on it (shown as "Last updated by") and saves the version it replaced into `entry_history` / `action_history`: the old values, who wrote that version and when, and who replaced it and when. Clients can only read the history tables (`read_entry_history`, `read_action_history`); only the trigger writes them, and they are deleted along with their entry/action.

## How to run

**Option A: script** (runs every file above in order, including all of `rpc/`)

```
npm install pg
node scripts/apply-schema.mjs
```

- First set `PROJECT_REF` at the top of `scripts/apply-schema.mjs`. It is not a secret: it's the subdomain of your project URL (`https://<project-ref>.supabase.co`), also shown under Project Settings -> General.
- Run it from an interactive terminal. The script **prompts for the database password** with the input hidden, so it never goes into a file or your shell history. The password is the one you set when creating the project (reset it under Project Settings -> Database if you've forgotten it).
- It connects directly to `db.<project-ref>.supabase.co`, which is IPv6-only on most plans. If you get a connection error, change `DB_HOST` in the script to the "Session pooler" host from the dashboard (Connect), e.g. `aws-0-<region>.pooler.supabase.com`.

**Option B: Supabase SQL Editor.** Paste and run `schema.sql`, `functions.sql`, `hooks.sql`, `triggers.sql`, then `policies.sql`, then each file in `rpc/`.

## Manual steps (not in the SQL files)

1. **Enable the sign-up hook**, after running `hooks.sql`: Supabase dashboard -> Authentication -> Hooks -> *Before User Created* -> Postgres function -> `public.reject_unlisted_signup`. Until you do this, nothing blocks non-staff from creating an account. Their data access is still blocked by RLS, but the hook keeps `auth.users` clean.
2. **Add the first staff member**, after all five files have run (the commented insert at the bottom of `schema.sql`):
   ```sql
   insert into public.staff (first_name, last_name, email)
   values ('First', 'Last', 'someone@byu.edu');   -- email must be lowercase
   ```
   They can then sign in with Google, and add the rest of the staff.

## Re-running and changing the schema

- The files are safe to re-run on a project that already has **this** schema (`if not exists`, `create or replace`, `drop ... if exists`).
- They **do not migrate** an older version of the tables. `create table if not exists` skips a table that already exists, even if its columns differ. If you ran an earlier version (for example one with a `ta` table or join tables) and have no data to keep, drop the old tables first:
  ```sql
  drop table if exists public.student_entry, public.student_action,
    public.entry, public.action, public.staff, public.ta, public.student cascade;
  ```
  Do not do this on a project with real student data.

## Assignments

Assignments live in their own `assignment` table (just a name each, not tied to a semester), filled by **Settings → Import assignments** from a Canvas gradebook export (`create_assignments_bulk`; the list is read with `read_assignments`). An entry points at one with `entry.assignment_id` (a foreign key, `on delete restrict`), so only a real assignment can be saved. `read_entries` and `read_entry_history` read through the `entry_with_assignment` / `entry_history_with_assignment` views, which add the assignment's name as `assignment`, so the app still sees a name on every entry.

A student has at most one AI entry per assignment (a unique index on `entry(student_id, assignment_id)`; since a student row belongs to one semester, the same assignment can have an entry for the same person in a different semester). `assignment_key()` decides whether two names are the same assignment: capitalization and spacing are ignored, and numbered `HW 01` and `Homework 1` match. `schema.sql` also converts a database that still has the old free-text `entry.assignment` column: each distinct name becomes an `assignment` row, entries and their history point at it, and the text columns are dropped. That conversion cannot make the unique index if one student has two entries for names `assignment_key()` treats as the same; find them first with:

```sql
select student_id, public.assignment_key(assignment) as assignment, array_agg(id order by id) as entry_ids
from public.entry
group by student_id, public.assignment_key(assignment)
having count(*) > 1;
```

Review and resolve duplicates manually before running `schema.sql`; no entries are removed automatically.

## How access works (summary)

- Every table has RLS on. With no matching policy, a role can read and write nothing.
- `policies.sql` lets a signed-in user (`authenticated` role) do anything on the tables only if `is_active_staff()` is true: their JWT's user id matches a `staff.user_id` row where `staff.active` is true.
- The `service_role` key and the direct DB connection bypass RLS. Keep both secret.
- Adding a staff row by email allows that person to sign in. On first sign-in, a trigger fills in `staff.user_id`.
- Setting `staff.active = false` removes the person's `auth.users` row (so they can't renew their login) but keeps the staff row, so past entries still show who made them. Staff are deactivated, never deleted: `entry.entered_by` and `action.entered_by` use `on delete restrict`, so you can't delete a `staff` row while there are still entries or actions associated with it.

Actions have an `action_type` enum: `student talked with a TA`, `student talked with a professor`, or `other`. Existing action rows are assigned `other` when this column is added.

When unresolving an entry, `set_entry_resolved` can append an optional note to the entry's existing notes. Run `rpc/set_entry_resolved.sql` in Supabase to apply this RPC change.

`update_student` accepts `p_clear_lab_section: true` to remove a lab section. Run `rpc/update_student.sql` in Supabase to apply this RPC change.

## Not yet tested

None of this has been run against a real Supabase project. Things to verify when it is:
- The sign-up hook's return format (empty object to allow, `error` with `http_code` to reject) against Supabase's current docs.
- That the trigger on `auth.users` can be created by the `postgres` role the script connects as.
