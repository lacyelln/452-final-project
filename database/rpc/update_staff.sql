-- RPC: Update staff member. Called from the client as
--   supabase.rpc('update_staff', { p_id: 3, p_sections: [1, 12, 14] })
--   supabase.rpc('update_staff', { p_id: 3, p_active: false })           -- deactivate
-- Returns the updated staff row.
--
-- Partial update, same shape as update_student: pass p_id plus the fields to change; a field
-- you leave out (or send blank) keeps its current value. Passing nothing but p_id is an error
-- ("Nothing to update"). Every column except id and user_id can be changed; user_id is never
-- writable by clients (policies.sql) and this function doesn't touch it.
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * Setting p_active = false fires the staff_remove_login trigger (triggers.sql), which deletes
--     that person's login so they can't sign in again. Their staff row stays, so entries and
--     actions they wrote still show who made them. p_active = true makes them eligible to sign
--     in again (they request a new code).
--   * p_sections replaces the whole list (it isn't appended to). An empty list is a real value
--     and clears the sections; leaving p_sections out keeps the current ones.
--   * The email is trimmed and lowercased (the table requires lowercase). Changing it to one
--     another row already has is a unique-violation error. Be careful changing the email of
--     someone who has already signed in: their login is still tied to the old address.
--   * Names are trimmed; a blank name counts as "not given".
--   * Any active staff member can update any staff row, including their own active flag.
--   * Raises "No staff member with id N" if nothing was updated. That also happens when RLS
--     hides the row from you, so you can't tell "doesn't exist" from "not allowed".
-- Requires schema.sql, functions.sql, triggers.sql and policies.sql first.

begin;

-- Drop every existing version of this function (any argument list) first, so changing
-- the signature doesn't leave a duplicate. The helper is defined in functions.sql.
select private.drop_function_versions('update_staff');

create function public.update_staff(
  p_id         bigint,
  p_first_name text    default null,
  p_last_name  text    default null,
  p_email      text    default null,
  p_sections   bigint[] default null,
  p_active     boolean default null,
  p_role       public.staff_role default null
)
returns public.staff
language plpgsql
set search_path = ''
as $$
declare
  result public.staff;
begin
  -- Count the fields that would really change something (blank text counts as not given).
  if num_nonnulls(nullif(trim(p_first_name), ''), nullif(trim(p_last_name), ''),
                  nullif(lower(trim(p_email)), ''), p_sections, p_active, p_role) = 0 then
    raise exception 'Nothing to update: pass at least one field besides p_id';
  end if;

  update public.staff set
    first_name = coalesce(nullif(trim(p_first_name), ''), first_name),
    last_name  = coalesce(nullif(trim(p_last_name), ''), last_name),
    email      = coalesce(nullif(lower(trim(p_email)), ''), email),
    sections   = coalesce(p_sections, sections),
    active     = coalesce(p_active, active),
    role       = coalesce(p_role, role)
  where id = p_id
  returning * into result;

  if not found then
    raise exception 'No staff member with id %', p_id using errcode = 'no_data_found';
  end if;

  return result;
end;
$$;

-- New functions are executable by everyone by default; narrow that to signed-in users.
revoke execute on function public.update_staff(bigint, text, text, text, bigint[], boolean, public.staff_role) from public, anon;
grant execute on function public.update_staff(bigint, text, text, text, bigint[], boolean, public.staff_role) to authenticated;

commit;
