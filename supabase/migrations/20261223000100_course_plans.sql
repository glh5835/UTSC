-- One private, versioned long-term plan per student. Planned courses never
-- modify the profile's self-reported completions or confirmed skills.
create table public.course_plans (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  plan jsonb not null check (
    jsonb_typeof(plan) = 'object' and plan @> '{"version":1}' and
    octet_length(plan::text) <= 65536
  ),
  revision integer not null default 1 check (revision > 0)
);

alter table public.course_plans enable row level security;
revoke all on public.course_plans from public, anon, authenticated;
grant select, insert, update, delete on public.course_plans to authenticated;
grant select on public.course_plans to service_role;

create policy course_plans_own on public.course_plans
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
