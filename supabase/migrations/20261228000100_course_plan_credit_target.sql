-- A double degree needs 25 credits instead of 20. Such a plan records its credit
-- target, so alternatives must accept that one optional value.
create or replace function public.check_and_archive_course_plan_option()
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
     or (p - array['version','program','years','startYear','showSkills','completed','terms','prefilled','creditTarget']) <> '{}'::jsonb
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

  -- Optional: which planned courses the program template inserted.
  if p ? 'prefilled' then
    if jsonb_typeof(p->'prefilled') <> 'array' then
      raise exception 'Invalid template courses' using errcode = '23514';
    end if;
    if jsonb_array_length(p->'prefilled') > 1000 or exists (
      select 1 from jsonb_array_elements_text(p->'prefilled') as c(code)
      where code is null or code !~ '^[A-Z]{3}[A-Z0-9][0-9]{2}([HY][1-9])?$'
    ) then
      raise exception 'Invalid template courses' using errcode = '23514';
    end if;
  end if;

  -- Optional: only a double degree stores a credit target.
  if p ? 'creditTarget' and p->'creditTarget' <> '25'::jsonb then
    raise exception 'Invalid credit target' using errcode = '23514';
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
