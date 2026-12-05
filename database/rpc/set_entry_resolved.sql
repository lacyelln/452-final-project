-- RPC: Mark an AI-use entry resolved (or not). Called from the client as
--   supabase.rpc('set_entry_resolved', { p_id: 12, p_resolved: true })
-- Returns the updated entry row.
--
-- Unlike update_entry (author only), any active staff member may resolve any entry, so this runs
-- as the function owner and checks is_active_staff() itself. It changes only the resolved column.
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

select private.drop_function_versions('set_entry_resolved');

create function public.set_entry_resolved(p_id bigint, p_resolved boolean)
returns public.entry
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.entry;
begin
  if not public.is_active_staff() then
    raise exception 'Only active staff can resolve entries' using errcode = 'insufficient_privilege';
  end if;

  update public.entry set resolved = coalesce(p_resolved, false)
  where id = p_id
  returning * into result;

  if not found then
    raise exception 'No entry with id %', p_id using errcode = 'no_data_found';
  end if;

  return result;
end;
$$;

revoke execute on function public.set_entry_resolved(bigint, boolean) from public, anon;
grant execute on function public.set_entry_resolved(bigint, boolean) to authenticated;

commit;
