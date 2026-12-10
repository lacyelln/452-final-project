-- RPC: Add many assignments at once (the Settings > Import assignments tab). Called from the client as
--   supabase.rpc('create_assignments_bulk', { p_names: ['Lab 1a', 'Lab 1b', 'Homework 1a'] })
-- Returns only the assignments that were NEW, in the order given. Names that already exist are
-- left alone, so importing the same gradebook again (or a newer one with more assignments)
-- just adds what is missing.
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * Names are trimmed; blank ones and repeats within the list are ignored.
--   * "Already exists" is decided by assignment_key(): capitalization and spacing don't matter,
--     and "HW 1" counts as "Homework 1".
--   * The "active staff" policy on assignment decides who may add.
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

select private.drop_function_versions('create_assignments_bulk');

create function public.create_assignments_bulk(p_names text[])
returns setof public.assignment
language sql
set search_path = ''
as $$
  with given as (
    select trim(n.name) as name, min(n.ord) as ord
    from unnest(p_names) with ordinality as n(name, ord)
    where nullif(trim(n.name), '') is not null
    group by trim(n.name)
  ), firsts as (
    -- the same assignment spelled two ways in one list counts once (the earlier one wins)
    select distinct on (public.assignment_key(name)) name, ord
    from given
    order by public.assignment_key(name), ord
  )
  insert into public.assignment (name)
  select name from firsts order by ord
  on conflict do nothing
  returning *;
$$;

revoke execute on function public.create_assignments_bulk(text[]) from public, anon;
grant execute on function public.create_assignments_bulk(text[]) to authenticated;

commit;
