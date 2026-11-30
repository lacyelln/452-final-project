-- 4 of 5: triggers and the functions they run. Requires schema.sql first.
-- Safe to re-run (CREATE OR REPLACE / DROP TRIGGER IF EXISTS).
--
-- A trigger is a function that Postgres runs automatically when a row in a table is
-- inserted, updated or deleted.

begin;

-- When an auth.users row is created, link it to the matching staff row.
-- Also re-links a reactivated staff member, who gets a brand-new auth.users row.
create or replace function public.link_staff_to_auth_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.staff set user_id = new.id
  where email = lower(new.email) and active;
  return new;
end;
$$;

revoke execute on function public.link_staff_to_auth_user() from public, anon, authenticated;

drop trigger if exists link_staff_on_signup on auth.users;
create trigger link_staff_on_signup
  after insert on auth.users
  for each row execute function public.link_staff_to_auth_user();

-- Removing a staff member's access deletes their auth.users row (ends their sessions and
-- refresh tokens). That happens in two cases:
--   * the staff row is deactivated (active goes true -> false), or
--   * the staff row is deleted.
-- One trigger covers both. The condition lives in the function, not in a `when` clause,
-- because a `when` that mentions NEW isn't allowed on a trigger that also fires on DELETE.
create or replace function public.remove_auth_user_on_staff_removed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid;
begin
  if tg_op = 'DELETE' then
    target := old.user_id;
  elsif old.active and not new.active then
    target := old.user_id;
  end if;

  if target is not null then
    delete from auth.users where id = target;
  end if;
  return null; -- the return value of an AFTER trigger is ignored
end;
$$;

revoke execute on function public.remove_auth_user_on_staff_removed() from public, anon, authenticated;

drop trigger if exists staff_remove_login on public.staff;
create trigger staff_remove_login
  after update of active or delete on public.staff
  for each row
  execute function public.remove_auth_user_on_staff_removed();

commit;
