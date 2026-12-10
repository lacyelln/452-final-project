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

-- Edit history for entries and actions. Before an entry/action row is updated, if one of its
-- editable values really changes, this (1) stamps updated_by/updated_at on the row and
-- (2) saves the version being replaced into entry_history/action_history.
--   * A signed-in user is always recorded as the editor, with the current time, whatever
--     the client sent, so it can't be forged.
--   * A direct database connection has no signed-in user (current_staff_id() is null). It
--     may set updated_by/updated_at itself (the seed script does, to make test edits);
--     if it doesn't, the time is now and the editor is the original author.
-- Security definer because clients have no insert privilege on the history tables.
create or replace function public.record_entry_edit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  editor bigint := public.current_staff_id();
begin
  if (old.student_id, old.assignment_id, old.notes, old.date, old.submission_link, old.resolved)
     is not distinct from
     (new.student_id, new.assignment_id, new.notes, new.date, new.submission_link, new.resolved) then
    return new; -- nothing the user can see changed
  end if;

  if editor is not null then
    new.updated_by := editor;
    new.updated_at := now();
  else
    new.updated_by := coalesce(new.updated_by, old.entered_by);
    if new.updated_at is not distinct from old.updated_at then new.updated_at := now(); end if;
  end if;

  insert into public.entry_history
    (entry_id, student_id, assignment_id, notes, date, submission_link, resolved,
     written_by, written_at, changed_by, changed_at)
  values
    (old.id, old.student_id, old.assignment_id, old.notes, old.date, old.submission_link, old.resolved,
     coalesce(old.updated_by, old.entered_by), coalesce(old.updated_at, old.created_at),
     new.updated_by, new.updated_at);
  return new;
end;
$$;

create or replace function public.record_action_edit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  editor bigint := public.current_staff_id();
begin
  if (old.student_id, old.action_type, old.description, old.date)
     is not distinct from
     (new.student_id, new.action_type, new.description, new.date) then
    return new;
  end if;

  if editor is not null then
    new.updated_by := editor;
    new.updated_at := now();
  else
    new.updated_by := coalesce(new.updated_by, old.entered_by);
    if new.updated_at is not distinct from old.updated_at then new.updated_at := now(); end if;
  end if;

  insert into public.action_history
    (action_id, student_id, action_type, description, date,
     written_by, written_at, changed_by, changed_at)
  values
    (old.id, old.student_id, old.action_type, old.description, old.date,
     coalesce(old.updated_by, old.entered_by), coalesce(old.updated_at, old.created_at),
     new.updated_by, new.updated_at);
  return new;
end;
$$;

revoke execute on function public.record_entry_edit() from public, anon, authenticated;
revoke execute on function public.record_action_edit() from public, anon, authenticated;

drop trigger if exists entry_record_edit on public.entry;
create trigger entry_record_edit
  before update on public.entry
  for each row execute function public.record_entry_edit();

drop trigger if exists action_record_edit on public.action;
create trigger action_record_edit
  before update on public.action
  for each row execute function public.record_action_edit();

commit;
