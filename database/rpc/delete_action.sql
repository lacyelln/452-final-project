-- RPC: Delete student action. Called from the client as
--   supabase.rpc('delete_action', { p_id: 12 })
-- Returns the deleted action row.
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * Any active staff member may delete any action, not just the one who wrote it (the
--     "staff can delete actions" policy in policies.sql). Editing is author-only; deleting isn't.
--     To make deletes author-only too, change that policy.
--   * Raises "No action with id N" if nothing was deleted. That also happens when RLS hides
--     the row from you (for example if your login isn't an active staff row), so you can't
--     tell "doesn't exist" from "not allowed".
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

-- Drop every existing version of this function (any argument list) first, so changing
-- the signature doesn't leave a duplicate. The helper is defined in functions.sql.
select private.drop_function_versions('delete_action');

create function public.delete_action(p_id bigint)
returns public.action
language plpgsql
set search_path = ''
as $$
declare
  result public.action;
begin
  delete from public.action where id = p_id returning * into result;

  if not found then
    raise exception 'No action with id %', p_id using errcode = 'no_data_found';
  end if;

  return result;
end;
$$;

-- New functions are executable by everyone by default; narrow that to signed-in users.
revoke execute on function public.delete_action(bigint) from public, anon;
grant execute on function public.delete_action(bigint) to authenticated;

commit;
