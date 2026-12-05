-- RPC: Read student actions, optionally limited to one semester. Called from the client as
--   supabase.rpc('read_actions')                          -- every action
--   supabase.rpc('read_actions', { p_semester_id: 2 })    -- actions about students in that semester
-- Returns action rows, newest first (the API may cut that off at its row limit; page with .range()).
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Any active staff member can read every action (the "staff can read actions" policy).
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

select private.drop_function_versions('read_actions');

create function public.read_actions(p_semester_id bigint default null)
returns setof public.action
language sql stable
set search_path = ''
as $$
  select a.* from public.action a
  where p_semester_id is null or exists (
    select 1 from public.student s
    where s.id = a.student_id and s.semester_id = p_semester_id)
  order by a.date desc, a.id desc;
$$;

revoke execute on function public.read_actions(bigint) from public, anon;
grant execute on function public.read_actions(bigint) to authenticated;

commit;
