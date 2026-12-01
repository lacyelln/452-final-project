-- RPC: Create semester. Called from the client as
--   supabase.rpc('create_semester', { p_name: 'Fall 2026' })
--   supabase.rpc('create_semester', { p_name: 'Fall 2026', p_lecture_sections: [1, 2], p_lab_sections: [11, 12, 13] })
-- Returns the new semester row (including its id, which students are created under).
-- The section lists are optional (default: none); they say which section numbers are lecture,
-- lab and online sections this semester (used by the Canvas import).
--
-- Conventions for everything in database/rpc/ are in database/rpc/README.md.
-- Notes specific to this one:
--   * The name is trimmed. A blank name becomes null, which the table rejects (not null).
--   * A null section list is stored as an empty list.
--   * Fails with a unique-violation error if a semester with that name already exists.
--   * The "active staff" RLS policy on `semester` decides who may insert.
-- Requires schema.sql, functions.sql and policies.sql first.

begin;

-- Drop every existing version of this function (any argument list) first, so changing
-- the signature doesn't leave a duplicate. The helper is defined in functions.sql.
select private.drop_function_versions('create_semester');

create function public.create_semester(
  p_name             text,
  p_lecture_sections bigint[] default '{}',
  p_lab_sections     bigint[] default '{}',
  p_online_sections  bigint[] default '{}'
)
returns public.semester
language sql
set search_path = ''
as $$
  insert into public.semester (name, lecture_sections, lab_sections, online_sections)
  values (
    nullif(trim(p_name), ''),
    coalesce(p_lecture_sections, '{}'),
    coalesce(p_lab_sections, '{}'),
    coalesce(p_online_sections, '{}')
  )
  returning *;
$$;

-- New functions are executable by everyone by default; narrow that to signed-in users.
revoke execute on function public.create_semester(text, bigint[], bigint[], bigint[]) from public, anon;
grant execute on function public.create_semester(text, bigint[], bigint[], bigint[]) to authenticated;

commit;
