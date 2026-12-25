-- The existing primary plan and its history are independent of these alternatives.
create table public.course_plan_options (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (
    char_length(name) between 1 and 32 and name = btrim(name)
    and name !~ '[[:cntrl:]]' and name ~ '[^[:space:]]'
  ),
  plan jsonb not null,
  revision integer not null default 1 check (revision > 0),
  saved_at timestamptz not null default clock_timestamp(),
  source_key text check (source_key ~ '^[0-9a-f]{64}$'),
  unique (user_id, source_key),
  unique (user_id, id)
);
create unique index course_plan_options_owner_name
  on public.course_plan_options (user_id, lower(name));

create table public.course_plan_option_history (
  user_id uuid not null,
  option_id uuid not null,
  revision integer not null check (revision > 0),
  plan jsonb not null,
  saved_at timestamptz not null,
  primary key (user_id, option_id, revision),
  foreign key (user_id, option_id)
    references public.course_plan_options(user_id, id) on delete cascade
);

alter table public.course_plan_options enable row level security;
alter table public.course_plan_option_history enable row level security;
revoke all on public.course_plan_options, public.course_plan_option_history
  from public, anon, authenticated, service_role;
grant select on public.course_plan_options, public.course_plan_option_history
  to authenticated, service_role;
-- Creation is available only through the serialized, quota-checked import below.
grant update (name, plan, revision), delete on public.course_plan_options to authenticated;
create policy course_plan_options_read on public.course_plan_options
  for select to authenticated using (user_id = (select auth.uid()));
create policy course_plan_options_edit on public.course_plan_options
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy course_plan_options_remove on public.course_plan_options
  for delete to authenticated using (user_id = (select auth.uid()));
create policy course_plan_option_history_read on public.course_plan_option_history
  for select to authenticated using (user_id = (select auth.uid()));

-- Validate both imports and normal edits against the v1 planner shape. Unknown
-- course codes are allowed so a catalogue revision cannot destroy old choices.
create function public.check_and_archive_course_plan_option()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  p jsonb := new.plan;
  slot record;
  all_codes jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 65536
     or not (p ?& array['version','program','years','startYear','showSkills','completed','terms'])
     or (p - array['version','program','years','startYear','showSkills','completed','terms']) <> '{}'::jsonb
     or p->'version' <> '1'::jsonb or p->'years' not in ('4'::jsonb, '5'::jsonb)
     or jsonb_typeof(p->'startYear') <> 'number' or p->>'startYear' !~ '^(20[0-9]{2}|2100)$'
     or jsonb_typeof(p->'program') <> 'string'
     or p->>'program' not in ('custom','cs-specialist','cs-minor','math-major','stats-ml-ds')
     or jsonb_typeof(p->'showSkills') <> 'boolean'
     or jsonb_typeof(p->'completed') <> 'array' or jsonb_typeof(p->'terms') <> 'object' then
    raise exception 'Invalid course plan' using errcode = '23514';
  end if;
  all_codes := p->'completed';
  for slot in select * from jsonb_each(p->'terms') loop
    if slot.key !~ '^[1-5]-(fall|winter|summer)$'
       or (slot.key like '5-%' and p->'years' = '4'::jsonb)
       or jsonb_typeof(slot.value) <> 'array' then
      raise exception 'Invalid course plan term' using errcode = '23514';
    end if;
    all_codes := all_codes || slot.value;
  end loop;
  if jsonb_array_length(p->'completed') > 1000
     or exists (select 1 from jsonb_each(p->'terms') where jsonb_array_length(value) > 1000)
     or exists (
       select 1 from jsonb_array_elements_text(all_codes) as c(code)
       where code is null or code !~ '^[A-Z]{3}[A-Z0-9][0-9]{2}([HY][1-9])?$'
     ) or exists (
       select 1 from jsonb_array_elements_text(all_codes) as c(code)
       group by case when length(code) = 6 then code || 'H3' else code end having count(*) > 1
     ) then
    raise exception 'Invalid or duplicated course' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if new.revision is distinct from old.revision::bigint + 1 then
      raise exception 'The revision must advance by one' using errcode = '23514';
    end if;
    insert into public.course_plan_option_history (user_id, option_id, revision, plan, saved_at)
      values (old.user_id, old.id, old.revision, old.plan, old.saved_at);
    delete from public.course_plan_option_history
      where user_id = old.user_id and option_id = old.id and revision <= old.revision - 20;
  end if;
  new.saved_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function public.check_and_archive_course_plan_option()
  from public, anon, authenticated, service_role;
create trigger check_and_archive_course_plan_option
  before insert or update on public.course_plan_options
  for each row execute function public.check_and_archive_course_plan_option();

-- One transaction per batch. Repeated source keys never edit the account copy,
-- even when the student has renamed or changed it since the initial import.
create function public.import_course_plan_options(p_user_id uuid, p_options jsonb)
returns setof public.course_plan_options
language plpgsql security definer set search_path = ''
as $$
declare
  item jsonb;
  original_name text;
  candidate text;
  suffix text;
  counter integer;
  incoming_key text;
  used integer;
  added public.course_plan_options%rowtype;
begin
  if p_user_id is null or p_user_id is distinct from auth.uid() then
    raise exception 'Account mismatch' using errcode = '42501';
  end if;
  if jsonb_typeof(p_options) is distinct from 'array' or octet_length(p_options::text) > 400000 then
    raise exception 'Invalid plan import' using errcode = '22023';
  end if;
  if jsonb_array_length(p_options) not between 1 and 6 then
    raise exception 'Import one to six plans' using errcode = '22023';
  end if;

  -- Lock the owner's profile even when this is their first option, so two
  -- simultaneous imports cannot both claim the last free slot.
  perform 1 from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Missing account profile' using errcode = '23503';
  end if;
  select count(*) into used from public.course_plan_options where user_id = p_user_id;
  for item in select value from jsonb_array_elements(p_options) loop
    if jsonb_typeof(item) <> 'object' or (item - array['name','plan','source_key']) <> '{}'::jsonb
       or jsonb_typeof(item->'name') is distinct from 'string'
       or jsonb_typeof(item->'plan') is distinct from 'object'
       or (item ? 'source_key' and jsonb_typeof(item->'source_key') not in ('string','null')) then
      raise exception 'Invalid plan import item' using errcode = '22023';
    end if;
    original_name := btrim(item->>'name');
    incoming_key := item->>'source_key';
    if char_length(original_name) not between 1 and 32 or original_name ~ '[[:cntrl:]]'
       or original_name !~ '[^[:space:]]' or incoming_key !~ '^[0-9a-f]{64}$' then
      raise exception 'Invalid plan name or source key' using errcode = '22023';
    end if;
    if incoming_key is not null and exists (
      select 1 from public.course_plan_options where user_id = p_user_id and source_key = incoming_key
    ) then
      continue;
    end if;
    if used >= 12 then
      raise exception 'Plan limit reached' using errcode = 'P0001';
    end if;
    candidate := original_name;
    counter := 1;
    while exists (
      select 1 from public.course_plan_options where user_id = p_user_id and lower(name) = lower(candidate)
    ) loop
      counter := counter + 1;
      suffix := ' (' || counter || ')';
      candidate := left(original_name, 32 - char_length(suffix)) || suffix;
    end loop;
    insert into public.course_plan_options (user_id, name, plan, source_key)
      values (p_user_id, candidate, item->'plan', incoming_key) returning * into added;
    used := used + 1;
    return next added;
  end loop;
end;
$$;
revoke all on function public.import_course_plan_options(uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.import_course_plan_options(uuid, jsonb) to authenticated;

-- Restoring advances only the selected option, preserving its current name.
create function public.restore_course_plan_option(
  p_user_id uuid, p_option_id uuid, p_source_revision integer, p_expected_revision integer
)
returns setof public.course_plan_options
language plpgsql security invoker set search_path = ''
as $$
declare
  source_plan jsonb;
begin
  if p_user_id is null or p_user_id is distinct from auth.uid() then
    raise exception 'Account mismatch' using errcode = '42501';
  end if;
  perform 1 from public.course_plan_options
    where user_id = p_user_id and id = p_option_id and revision = p_expected_revision for update;
  if not found then return; end if;
  select h.plan into source_plan from public.course_plan_option_history h
    where h.user_id = p_user_id and h.option_id = p_option_id and h.revision = p_source_revision;
  if not found then return; end if;
  return query
    update public.course_plan_options as o
       set plan = source_plan, revision = o.revision + 1
     where o.user_id = p_user_id and o.id = p_option_id and o.revision = p_expected_revision
     returning o.*;
end;
$$;
revoke all on function public.restore_course_plan_option(uuid, uuid, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.restore_course_plan_option(uuid, uuid, integer, integer) to authenticated;
