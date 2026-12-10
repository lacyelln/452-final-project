-- RPC: Read the list of assignments an AI entry can be about. Called from the client as
--   supabase.rpc('read_assignments')                          -- every assignment
--   supabase.rpc('read_assignments', { p_name: 'lab 1' })     -- names containing "lab 1"
--   supabase.rpc('read_assignments', { p_id: 3 })             -- one assignment
-- Returns assignment rows (id, name) in the order they were imported, which is the order they
-- appear in the Canvas gradebook (so roughly the order of the course).
--
-- Both arguments are optional; a missing one keeps every row. p_name is a case-insensitive
-- "contains" match (position(), so a % or _ typed in the name isn't treated as a wildcard).
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Any active staff member can read the list (the "active staff" policy on assignment).
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

select private.drop_function_versions('read_assignments');

create function public.read_assignments(
  p_id   bigint default null,
  p_name text   default null
)
returns setof public.assignment
language sql stable
set search_path = ''
as $$
  select a.* from public.assignment a
  where (p_id   is null or a.id = p_id)
    and (p_name is null or position(lower(trim(p_name)) in lower(a.name)) > 0)
  order by a.id;
$$;

revoke execute on function public.read_assignments(bigint, text) from public, anon;
grant execute on function public.read_assignments(bigint, text) to authenticated;

commit;
