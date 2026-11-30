-- RPC: Read staff, filtered by any combination of the arguments below. Called from the client as
--   supabase.rpc('read_staff')                                    -- everyone, active or not
--   supabase.rpc('read_staff', { p_active: true })                -- only active staff
--   supabase.rpc('read_staff', { p_section: 12 })                 -- staff who have section 12
--   supabase.rpc('read_staff', { p_name: 'jane' })                -- name contains "jane"
--
-- Same pattern as read_students: every argument is optional, a missing one is null, and
-- `(p_x is null or ...)` then keeps every row, so only the filters you pass narrow the result
-- (combined with AND). Adding a column later means one more argument and one more line.
--
--   * p_id: exact match.
--   * p_name: case-insensitive "contains" match against "first last" ('jane d' finds
--     'Jane Doe'). Uses position(), not ilike, so a % or _ isn't treated as a wildcard.
--   * p_email: exact match (trimmed, lowercased, like staff emails are stored).
--   * p_section: staff whose sections list contains that number.
--   * p_active: true = active staff, false = deactivated, null = both.
--
-- Only for reads. Don't copy the all-optional pattern into update/delete functions: a
-- forgotten argument would then mean "every row".
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * Any active staff member can read every staff row (the "active staff" policy on `staff`),
--     including user_id (the linked login) and inactive people.
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

-- Drop every existing version of this function (any argument list) first, so changing
-- the signature doesn't leave a duplicate. The helper is defined in functions.sql.
select private.drop_function_versions('read_staff');

create function public.read_staff(
  p_id      bigint  default null,
  p_name    text    default null,
  p_email   text    default null,
  p_section bigint  default null,
  p_active  boolean default null
)
returns setof public.staff
language sql stable
set search_path = ''
as $$
  select * from public.staff
  where (p_id      is null or id = p_id)
    and (p_name    is null or position(lower(trim(p_name)) in lower(first_name || ' ' || last_name)) > 0)
    and (p_email   is null or email = lower(trim(p_email)))
    and (p_section is null or p_section = any(sections))
    and (p_active  is null or active = p_active)
  order by last_name, first_name;
$$;

-- New functions are executable by everyone by default; narrow that to signed-in users.
revoke execute on function public.read_staff(bigint, text, text, bigint, boolean) from public, anon;
grant execute on function public.read_staff(bigint, text, text, bigint, boolean) to authenticated;

commit;
