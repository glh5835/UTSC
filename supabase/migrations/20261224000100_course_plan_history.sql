-- Plans that predate this migration have no reliable save time.
alter table public.course_plans add column saved_at timestamptz;

create table public.course_plan_history (
  user_id uuid not null references public.course_plans(user_id) on delete cascade,
  revision integer not null check (revision > 0),
  plan jsonb not null,
  saved_at timestamptz,
  primary key (user_id, revision)
);

alter table public.course_plan_history enable row level security;
revoke all on public.course_plan_history from public, anon, authenticated, service_role;
grant select on public.course_plan_history to authenticated, service_role;
create policy course_plan_history_own on public.course_plan_history
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Archive on the same transaction as the write. Failed writes, including
-- failed validation of the new plan, must also undo the history changes.
create function public.archive_course_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.revision is distinct from 1 then
      raise exception 'New plans must start at revision 1' using errcode = '23514';
    end if;
  else
    if new.user_id is distinct from old.user_id then
      raise exception 'Plan ownership cannot change' using errcode = '42501';
    end if;
    if new.revision is distinct from old.revision::bigint + 1 then
      raise exception 'The revision must advance by one' using errcode = '23514';
    end if;

    insert into public.course_plan_history (user_id, revision, plan, saved_at)
      values (old.user_id, old.revision, old.plan, old.saved_at);
    -- The revision sequence is contiguous. Keep twenty previous versions
    -- in addition to the current row, independently for each account.
    delete from public.course_plan_history
      where user_id = old.user_id and revision <= old.revision - 20;
  end if;
  new.saved_at := pg_catalog.clock_timestamp();
  return new;
end;
$$;

revoke all on function public.archive_course_plan() from public, anon, authenticated, service_role;
create trigger archive_course_plan_before_write
  before insert or update on public.course_plans
  for each row execute function public.archive_course_plan();

-- A restore is a new, conditional save. Read the source into a local copy
-- before the trigger can retire it at the twenty-version retention boundary.
create function public.restore_course_plan(
  p_user_id uuid, p_source_revision integer, p_expected_revision integer
)
returns setof public.course_plans
language plpgsql
security invoker
set search_path = ''
as $$
declare
  source_plan jsonb;
begin
  if p_user_id is null or p_user_id is distinct from auth.uid() then
    raise exception 'Only the plan owner may restore a version' using errcode = '42501';
  end if;

  -- Serialize restores with normal saves. A stale page, missing current
  -- plan or unavailable historical version returns zero rows without writing.
  perform 1 from public.course_plans
    where user_id = p_user_id and revision = p_expected_revision
    for update;
  if not found then return; end if;

  select h.plan into source_plan from public.course_plan_history as h
    where h.user_id = p_user_id and h.revision = p_source_revision;
  if not found then return; end if;

  return query
    update public.course_plans as c
      set plan = source_plan, revision = c.revision + 1
      where c.user_id = p_user_id and c.revision = p_expected_revision
      returning c.*;
end;
$$;

revoke all on function public.restore_course_plan(uuid, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.restore_course_plan(uuid, integer, integer) to authenticated;
