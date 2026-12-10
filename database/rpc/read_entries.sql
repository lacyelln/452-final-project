-- RPC: Read AI entries, filtered by any combination of the arguments below. Called from the client as
--   supabase.rpc('read_entries', { p_student_id: 7 })                          -- every entry for one student
--   supabase.rpc('read_entries', { p_assignment: 'hw3' })                      -- entries whose assignment contains "hw3"
--   supabase.rpc('read_entries', { p_assignment: 'hw3', p_semester_id: 2 })    -- ...in one semester
--
-- Same pattern as read_students and read_staff: every argument is optional, a missing one is
-- null, and `(p_x is null or ...)` then keeps every row, so only the filters you pass narrow the
-- result (combined with AND). Adding a column later means one more argument and one more line.
-- Newest first (by date, then id). With no arguments it returns EVERY entry (the API may cut
-- that off at its row limit; page with .range() if you need them all).
--
--   * p_id: exact match.
--   * p_student_id: entries about that student (one student row, so one semester).
--   * p_semester_id: entries about any student in that semester.
--   * p_assignment: case-insensitive "contains" match ('hw3' finds 'HW3 Part 2'). Uses
--     position(), not ilike, so a % or _ typed in the name isn't treated as a wildcard.
--     Numbered HW and Homework names are also matched against their shared assignment key.
--   * p_entered_by: entries written by that staff id.
--
-- Only for reads. Don't copy the all-optional pattern into update/delete functions: a
-- forgotten argument would then mean "every row".
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * Any active staff member can read every entry (the "staff can read entries" policy).
--   * Replaces the old read_entries_for_student: use p_student_id instead.
--   * Rows come from the entry_with_assignment view: every entry column (including assignment_id)
--     plus `assignment`, the assignment's name from the assignment table.
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

-- Drop every existing version of this function (any argument list) first, so changing
-- the signature doesn't leave a duplicate. The helper is defined in functions.sql.
select private.drop_function_versions('read_entries');

create function public.read_entries(
  p_id          bigint default null,
  p_student_id  bigint default null,
  p_semester_id bigint default null,
  p_assignment  text   default null,
  p_entered_by  bigint default null
)
returns setof public.entry_with_assignment
language sql stable
set search_path = ''
as $$
  select e.* from public.entry_with_assignment e
  where (p_id          is null or e.id = p_id)
    and (p_student_id  is null or e.student_id = p_student_id)
    and (p_semester_id is null or exists (
          select 1 from public.student s
          where s.id = e.student_id and s.semester_id = p_semester_id))
    and (p_assignment  is null or position(lower(trim(p_assignment)) in lower(e.assignment)) > 0
         or position(public.assignment_key(p_assignment) in public.assignment_key(e.assignment)) > 0)
    and (p_entered_by  is null or e.entered_by = p_entered_by)
  order by e.date desc, e.id desc;
$$;

-- New functions are executable by everyone by default; narrow that to signed-in users.
revoke execute on function public.read_entries(bigint, bigint, bigint, text, bigint) from public, anon;
grant execute on function public.read_entries(bigint, bigint, bigint, text, bigint) to authenticated;

commit;
