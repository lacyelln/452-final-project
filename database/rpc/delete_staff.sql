-- RPC: Delete staff member. Called from the client as
--   supabase.rpc('delete_staff', { p_id: 3 })
-- Returns the deleted staff row.
--
-- Only works for staff who have no entries or actions. entry.entered_by and action.entered_by
-- are `on delete restrict` (schema.sql), so if this person wrote anything, Postgres refuses
-- with a foreign-key violation (23503) and nothing is deleted. In that case deactivate them
-- instead: update_staff with p_active = false (that also removes their login). The app is
-- expected to try the delete and fall back to deactivating.
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * Deleting also removes the person's login (their auth.users row), via the staff_remove_login
--     trigger in triggers.sql, the same as deactivating does. So re-adding them later with
--     the same email works like a brand-new sign-up.
--   * Any active staff member can delete any staff row, including their own.
--   * Raises "No staff member with id N" if nothing was deleted. That also happens when RLS
--     hides the row from you, so you can't tell "doesn't exist" from "not allowed".
-- Requires schema.sql, functions.sql, triggers.sql and policies.sql first.

begin;

-- Drop every existing version of this function (any argument list) first, so changing
-- the signature doesn't leave a duplicate. The helper is defined in functions.sql.
select private.drop_function_versions('delete_staff');

create function public.delete_staff(p_id bigint)
returns public.staff
language plpgsql
set search_path = ''
as $$
declare
  result public.staff;
begin
  delete from public.staff where id = p_id returning * into result;

  if not found then
    raise exception 'No staff member with id %', p_id using errcode = 'no_data_found';
  end if;

  return result;
end;
$$;

-- New functions are executable by everyone by default; narrow that to signed-in users.
revoke execute on function public.delete_staff(bigint) from public, anon;
grant execute on function public.delete_staff(bigint) to authenticated;

commit;
