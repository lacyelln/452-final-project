-- RPC: Read the edit history of entrys, filtered by any combination of the arguments below.
--   supabase.rpc('read_entry_history', { p_entry_id: 12 })          -- every edit to one entry
--   supabase.rpc('read_entry_history', { p_changed_by: 3 })          -- every edit one staff member made
--   supabase.rpc('read_entry_history', { p_semester_id: 2 })         -- edits to entrys about students in a semester
--
-- Each row is the version an edit REPLACED (the old values), who wrote that version
-- (written_by/written_at) and who replaced it (changed_by/changed_at). The entry's current
-- values are on the entry itself. Newest edit first, so a entry's rows read from latest to
-- first edit. Every argument is optional (null = don't filter), like read_entries; only for reads.
--
--   * p_entry_id: edits to that entry.
--   * p_changed_by: edits made by that staff id.
--   * p_student_id: edits to entrys about that student.
--   * p_semester_id: edits to entrys about any student in that semester.
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Any active staff member can read it (the "staff can read entry history" policy). The rows
-- are written only by the edit trigger in triggers.sql.
-- Requires schema.sql, functions.sql, triggers.sql and policies.sql first.

begin;

select private.drop_function_versions('read_entry_history');

create function public.read_entry_history(
  p_entry_id    bigint default null,
  p_changed_by  bigint default null,
  p_student_id  bigint default null,
  p_semester_id bigint default null
)
returns setof public.entry_history_with_assignment
language sql stable
set search_path = ''
as $$
  select h.* from public.entry_history_with_assignment h
  where (p_entry_id   is null or h.entry_id = p_entry_id)
    and (p_changed_by is null or h.changed_by = p_changed_by)
    and (p_student_id is null or h.student_id = p_student_id)
    and (p_semester_id is null or exists (
          select 1 from public.student s
          where s.id = h.student_id and s.semester_id = p_semester_id))
  order by h.changed_at desc, h.id desc;
$$;

revoke execute on function public.read_entry_history(bigint, bigint, bigint, bigint) from public, anon;
grant execute on function public.read_entry_history(bigint, bigint, bigint, bigint) to authenticated;

commit;
