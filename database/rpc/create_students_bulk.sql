-- RPC: Create or update many students at once (the Canvas import). Called from the client as
--   supabase.rpc('create_students_bulk', {
--     p_semester_id: 1,
--     p_students: [
--       { full_name: 'Jane Doe', net_id: 'jdoe', lecture_section: 20, lab_section: 18, online: false },
--       { full_name: 'John Roe', net_id: 'jroe', lecture_section: 20, lab_section: null, online: true } ] })
-- Returns the students that were inserted or changed.
--
-- An upsert: a net_id that isn't in the semester yet is added; one that already is has its
-- lecture_section, lab_section and online flag updated to the values sent. So re-uploading a
-- newer Canvas export after students switch sections brings them up to date. A student whose
-- values are already identical is left untouched and is NOT in the returned rows.
--
-- One call, one transaction: either every change is made or (on an error) none are.
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * Each object needs full_name, net_id and lecture_section; lab_section may be null or missing,
--     and online defaults to false. Same cleaning as create_student: names trimmed, net IDs
--     trimmed and lowercased.
--   * full_name is only used when a student is first added. An existing student keeps their name,
--     so a name corrected by hand isn't overwritten by a later import.
--   * A semester that doesn't exist is a foreign-key error, and a missing required field a
--     not-null error, both of which cancel the whole call.
--   * The "active staff" RLS policy on `student` decides who may insert and update.
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

-- Drop every existing version of this function (any argument list) first, so changing
-- the signature doesn't leave a duplicate. The helper is defined in functions.sql.
select private.drop_function_versions('create_students_bulk');

create function public.create_students_bulk(
  p_semester_id bigint,
  p_students    jsonb
)
returns setof public.student
language sql
set search_path = ''
as $$
  insert into public.student as st (semester_id, full_name, lecture_section, lab_section, online, net_id)
  select
    p_semester_id,
    trim(s.full_name),
    s.lecture_section,
    s.lab_section,
    coalesce(s.online, false),
    lower(trim(s.net_id))
  from jsonb_to_recordset(p_students) as s(
    full_name       text,
    net_id          text,
    lecture_section bigint,
    lab_section     bigint,
    online          boolean
  )
  on conflict (net_id, semester_id) do update set
    lecture_section = excluded.lecture_section,
    lab_section     = excluded.lab_section,
    online          = excluded.online
  where (st.lecture_section, st.lab_section, st.online)
        is distinct from (excluded.lecture_section, excluded.lab_section, excluded.online)
  returning st.*;
$$;

-- New functions are executable by everyone by default; narrow that to signed-in users.
revoke execute on function public.create_students_bulk(bigint, jsonb) from public, anon;
grant execute on function public.create_students_bulk(bigint, jsonb) to authenticated;

commit;
