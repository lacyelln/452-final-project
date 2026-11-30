-- RPC: Read all actions for one student. Called from the client as
--   supabase.rpc('read_actions_for_student', { p_student_id: 7 })
-- Returns that student's action rows, newest first. A student with no actions (or an id
-- that doesn't exist) returns an empty list, not an error.
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * Any active staff member can read every action (the "staff can read actions" policy).
--   * entered_by is the author's staff id; look the name up with the staff reads.
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

-- Drop every existing version of this function (any argument list) first, so changing
-- the signature doesn't leave a duplicate. The helper is defined in functions.sql.
select private.drop_function_versions('read_actions_for_student');

create function public.read_actions_for_student(p_student_id bigint)
returns setof public.action
language sql stable
set search_path = ''
as $$
  select * from public.action
  where student_id = p_student_id
  order by date desc, id desc;
$$;

-- New functions are executable by everyone by default; narrow that to signed-in users.
revoke execute on function public.read_actions_for_student(bigint) from public, anon;
grant execute on function public.read_actions_for_student(bigint) to authenticated;

commit;
