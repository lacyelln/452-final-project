-- 1 of 5: tables and indexes
-- Safe to re-run on a project that already has THIS schema (uses IF NOT EXISTS).
-- Anything that changes an existing table (a new column, say): alter it by hand or drop the tables first.

begin;

do $$
begin
  create type public.action_type as enum (
    'student talked with a TA',
    'student talked with a professor',
    'other'
  );
exception
  when duplicate_object then null;
end;
$$;

-- What a staff member is: a TA or a professor (shown as a colored label on the staff list).
do $$
begin
  create type public.staff_role as enum ('TA', 'Professor');
exception
  when duplicate_object then null;
end;
$$;

-- One row per term (e.g. 'Fall 2026').
-- The three section lists say which section numbers exist this semester. The Canvas import uses
-- them to tell whether a student's section is a lecture or a lab section, and which are online.
create table if not exists public.semester (
  id               bigint generated always as identity primary key,
  name             varchar not null unique,
  lecture_sections bigint[] not null default '{}',
  lab_sections     bigint[] not null default '{}',
  online_sections  bigint[] not null default '{}'
);

-- One row per student PER semester
-- net_id is unique within a semester, not globally, so a student could retake the class
-- restrict: a semester can't be deleted while it still has students.
create table if not exists public.student (
  id              bigint generated always as identity primary key,
  semester_id     bigint not null references public.semester(id) on delete restrict,
  full_name       varchar not null, -- some students have middle names in gradescope, others don't, so doesn't make sense to split it up
  lecture_section bigint not null,
  lab_section     bigint, -- nullable: a student can have a lecture section but no lab section
  online          boolean not null default false,
  net_id          varchar not null, -- BYU email is net_id || '@byu.edu', so it isn't stored
  unique (net_id, semester_id)
);

-- A TA or professor. Rows are added (by existing staff) BEFORE the person ever signs in, so
-- user_id starts out null and is filled in when their auth.users row is created.
-- `sections` holds lab sections for TAs and lecture sections for professors
-- Staff are deactivated (active = false), never deleted, so entries keep their author.
create table if not exists public.staff (
  id          bigint generated always as identity primary key,
  first_name  varchar not null,
  last_name   varchar not null,
  sections    bigint[] not null default '{}', -- (lab and lecture numbers never overlap, so one generic column is enough).
  email       varchar not null unique check (email = lower(email)),
  active      boolean not null default true,
  role        public.staff_role not null default 'TA',
  user_id     uuid unique references auth.users(id) on delete set null
);

-- For databases created before the role column existed (everyone already there becomes a TA).
alter table public.staff add column if not exists role public.staff_role not null default 'TA';

-- The staff.id of whoever is making the request (null if there's no active staff member
-- behind the caller's JWT). Used as the default for entered_by below, so clients never
-- send entered_by themselves, and by the policies in policies.sql.
-- It lives here, not in functions.sql, because the entry/action column defaults need the
-- function to exist when those tables are created, and it needs `staff` to exist first.
create or replace function public.current_staff_id()
returns bigint
language sql stable security definer set search_path = ''
as $$
  select id from public.staff
  where user_id = (select auth.uid()) and active;
$$;

-- Assignment names are compared without regard to capitalization or surrounding spaces, and a
-- numbered "HW 01" is the same as "Homework 1". This is the form two names are compared in.
create or replace function public.assignment_key(name text)
returns text
language sql immutable strict
set search_path = ''
as $$
  select regexp_replace(lower(trim(name)), '^(hw|homework)[[:space:]]*0*([0-9]+)$', 'homework \2');
$$;

-- The list of assignments an AI entry can be about (imported from a Canvas gradebook in
-- Settings). It isn't tied to a semester: each row is just one assignment's name. Entries point
-- at a row here instead of holding free text, so a misspelled or made-up name can't be saved.
-- An assignment that has entries can't be deleted (restrict, on the entry side).
create table if not exists public.assignment (
  id   bigint generated always as identity primary key,
  name varchar not null
);
create unique index if not exists assignment_name_key_unique_idx on public.assignment(public.assignment_key(name));

-- One AI-use incident for one assignment. Deleting a student deletes their entries
-- (cascade). entered_by is `restrict`: a staff member who has entries can't be deleted.
-- entered_by defaults to the caller's staff id; if the client omits it, the database fills it in.
create table if not exists public.entry (
  id              bigint generated always as identity primary key,
  student_id      bigint not null references public.student(id) on delete cascade,
  assignment_id   bigint not null references public.assignment(id) on delete restrict,
  notes           varchar,                         -- the only nullable column
  entered_by      bigint not null default public.current_staff_id() references public.staff(id) on delete restrict,
  date            date not null default current_date,
  submission_link varchar not null,
  resolved        boolean not null default false,
  created_at      timestamptz not null default now(),
  -- Filled in by the edit trigger (triggers.sql), never by the client: who changed this entry
  -- last and when. Both stay null until the entry is edited. entered_by is never overwritten.
  updated_by      bigint references public.staff(id) on delete set null,
  updated_at      timestamptz
);

-- For databases created before these columns existed (create table above skips them).
alter table public.entry add column if not exists resolved boolean not null default false;
alter table public.entry add column if not exists created_at timestamptz not null default now();
alter table public.entry add column if not exists updated_by bigint references public.staff(id) on delete set null;
alter table public.entry add column if not exists updated_at timestamptz;

-- Something done about a student as a whole (not tied to one assignment), so it is
-- separate from entries. Deleting a student deletes their actions (cascade).
create table if not exists public.action (
  id           bigint generated always as identity primary key,
  student_id   bigint not null references public.student(id) on delete cascade,
  action_type  public.action_type not null default 'other',
  description  varchar not null,
  date         date not null default current_date,
  entered_by   bigint not null default public.current_staff_id() references public.staff(id) on delete restrict,
  created_at   timestamptz not null default now(),
  updated_by   bigint references public.staff(id) on delete set null, -- see entry.updated_by
  updated_at   timestamptz
);

-- Backfill existing databases; existing actions default to the catch-all category.
alter table public.action add column if not exists action_type public.action_type not null default 'other';
alter table public.action add column if not exists created_at timestamptz not null default now();
alter table public.action add column if not exists updated_by bigint references public.staff(id) on delete set null;
alter table public.action add column if not exists updated_at timestamptz;

-- Edit history. Every time an entry or action is edited, the trigger in triggers.sql saves
-- the version it replaced as one row here, so nothing is lost when people edit in turn.
-- Each row is a snapshot of the OLD values plus who wrote that version (written_by/written_at:
-- the original author for the first edit, the previous editor after that) and who replaced
-- it (changed_by/changed_at). Clients can only read these tables. Deleting the entry/action
-- (or its student) deletes its history too.
create table if not exists public.entry_history (
  id              bigint generated always as identity primary key,
  entry_id        bigint not null references public.entry(id) on delete cascade,
  student_id      bigint not null,
  assignment_id   bigint not null references public.assignment(id) on delete restrict,
  notes           varchar,
  date            date not null,
  submission_link varchar not null,
  resolved        boolean not null,
  written_by      bigint not null references public.staff(id) on delete restrict,
  written_at      timestamptz not null,
  changed_by      bigint not null references public.staff(id) on delete restrict,
  changed_at      timestamptz not null default now()
);

create table if not exists public.action_history (
  id           bigint generated always as identity primary key,
  action_id    bigint not null references public.action(id) on delete cascade,
  student_id   bigint not null,
  action_type  public.action_type not null,
  description  varchar not null,
  date         date not null,
  written_by   bigint not null references public.staff(id) on delete restrict,
  written_at   timestamptz not null,
  changed_by   bigint not null references public.staff(id) on delete restrict,
  changed_at   timestamptz not null default now()
);

create index if not exists entry_history_entry_id_idx   on public.entry_history(entry_id);
create index if not exists entry_history_changed_by_idx on public.entry_history(changed_by);
create index if not exists action_history_action_id_idx   on public.action_history(action_id);
create index if not exists action_history_changed_by_idx on public.action_history(changed_by);

-- One-time conversion for databases created when an entry held its assignment as free text
-- (the `assignment` column). Every distinct name becomes a row in `assignment`, the entries and
-- their history point at it, and the text columns go away. A database created from this file
-- has no such column, so this does nothing there (and nothing on a second run).
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'entry' and column_name = 'assignment') then
    insert into public.assignment (name)
      select distinct on (public.assignment_key(assignment)) trim(assignment) from public.entry
      order by public.assignment_key(assignment), trim(assignment)
      on conflict do nothing;

    alter table public.entry add column if not exists assignment_id bigint references public.assignment(id) on delete restrict;
    update public.entry e set assignment_id = a.id
      from public.assignment a where public.assignment_key(a.name) = public.assignment_key(e.assignment);
    alter table public.entry alter column assignment_id set not null;
    drop index if exists public.entry_student_assignment_key_unique_idx;
    alter table public.entry drop column assignment;
  end if;

  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'entry_history' and column_name = 'assignment') then
    -- names that only appear in old history (an assignment edited to a different name later)
    insert into public.assignment (name)
      select distinct on (public.assignment_key(assignment)) trim(assignment) from public.entry_history
      order by public.assignment_key(assignment), trim(assignment)
      on conflict do nothing;
    alter table public.entry_history add column if not exists assignment_id bigint references public.assignment(id) on delete restrict;
    update public.entry_history h set assignment_id = a.id
      from public.assignment a where public.assignment_key(a.name) = public.assignment_key(h.assignment);
    alter table public.entry_history alter column assignment_id set not null;
    alter table public.entry_history drop column assignment;
  end if;
end $$;

-- A student can have only one entry per assignment.
create unique index if not exists entry_student_assignment_id_unique_idx
  on public.entry(student_id, assignment_id);

-- Entries and their history as the app reads them: every column plus the assignment's name
-- (as `assignment`). security_invoker makes them follow the caller's row level security.
create or replace view public.entry_with_assignment with (security_invoker = true) as
  select e.*, a.name as assignment
  from public.entry e join public.assignment a on a.id = e.assignment_id;

create or replace view public.entry_history_with_assignment with (security_invoker = true) as
  select h.*, a.name as assignment
  from public.entry_history h join public.assignment a on a.id = h.assignment_id;

-- Postgres does not index foreign keys automatically. 
-- Allows fast lookup of "all actions" or "all entries" for a given student
create index if not exists student_semester_id_idx on public.student(semester_id);
create index if not exists entry_student_id_idx  on public.entry(student_id);
drop index if exists public.entry_student_assignment_unique_idx;
create index if not exists action_student_id_idx on public.action(student_id);

-- Student records are sensitive. Supabase exposes public tables through its REST API,
-- so every table has RLS enabled. With RLS on and no policy, a role gets nothing;
-- the service_role key and direct DB connections bypass RLS. Access is opened up in policies.sql.
alter table public.semester enable row level security;
alter table public.student enable row level security;
alter table public.staff   enable row level security;
alter table public.assignment enable row level security;
alter table public.entry   enable row level security;
alter table public.action  enable row level security;
alter table public.entry_history  enable row level security;
alter table public.action_history enable row level security;

commit;

-- ---------------------------------------------------------------------------
-- One-time bootstrap (run by hand, not part of the migration), AFTER all five
-- files have run: add the first staff member so they can sign in and add everyone
-- else.
--
--   insert into public.staff (first_name, last_name, email)
--   values ('First', 'Last', 'someone@byu.edu');   -- lowercase email
-- ---------------------------------------------------------------------------
