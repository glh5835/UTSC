-- Account-owned in-app event settings only: no subscriptions, jobs, mail or publication changes.
-- Do not apply to hosted projects without the separately approved staging rollout.
create schema event_notice_private;
revoke all on schema event_notice_private from public, anon, authenticated, service_role;

create table event_notice_private.accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  filter jsonb not null default '{"types":[],"topics":[]}'::jsonb,
  notify boolean not null default true,
  seen text[] not null default '{}'::text[],
  constraint event_notice_seen_bound check (cardinality(seen) <= 2048)
);
alter table event_notice_private.accounts enable row level security;
-- No direct API/table privileges or RLS policies: access only via the narrow identity-checked RPC.
revoke all on event_notice_private.accounts from public, anon, authenticated, service_role;

create function public.sync_event_notice_state(
  p_expected_user uuid,
  p_filter jsonb default null,
  p_notify boolean default null,
  p_seen text[] default '{}'::text[],
  p_initialize_only boolean default false
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  state event_notice_private.accounts%rowtype;
  wrote_first boolean;
  mutate boolean;
begin
  if caller is null or p_expected_user is distinct from caller then
    raise exception 'Account does not match the active session' using errcode = '42501';
  end if;
  if p_initialize_only is null or p_seen is null or cardinality(p_seen) > 512
     or coalesce(array_ndims(p_seen), 1) <> 1 then
    raise exception 'Invalid event revision batch' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_seen) as s(k)
             where k is null or octet_length(k) > 512 or k !~ '^.+:.+$' or k ~ '[[:cntrl:]]') then
    raise exception 'Invalid event revision key' using errcode = '22023';
  end if;
  if p_filter is not null then
    if jsonb_typeof(p_filter) <> 'object' or pg_column_size(p_filter) > 2048
      or not (p_filter ?& array['types','topics'])
      or (p_filter - 'types' - 'topics') <> '{}'::jsonb
      or jsonb_typeof(p_filter->'types') <> 'array' or jsonb_typeof(p_filter->'topics') <> 'array' then
      raise exception 'Invalid event filter' using errcode = '22023';
    end if;
    if jsonb_array_length(p_filter->'types') > 8 or jsonb_array_length(p_filter->'topics') > 7
      or not ((p_filter->'types') <@ '["competition","talk","networking","social","recruitment","volunteering","research","other"]'::jsonb)
      or not ((p_filter->'topics') <@ '["data_ai","software","finance","business","arts_culture","community","other"]'::jsonb)
      or (select count(distinct t) from jsonb_array_elements(p_filter->'types') as x(t)) <> jsonb_array_length(p_filter->'types')
      or (select count(distinct t) from jsonb_array_elements(p_filter->'topics') as x(t)) <> jsonb_array_length(p_filter->'topics') then
      raise exception 'Invalid event tags' using errcode = '22023';
    end if;
  end if;
  mutate := p_filter is not null or p_notify is not null or cardinality(p_seen) > 0;
  if not mutate then
    select * into state from event_notice_private.accounts where user_id = caller;
    if not found then
      return '{"initialized":false,"filter":{"types":[],"topics":[]},"notify":true,"seen":[]}'::jsonb;
    end if;
  else
    -- Serialize every mutation of one account, including simultaneous first writes.
    insert into event_notice_private.accounts(user_id) values (caller)
      on conflict (user_id) do nothing;
    wrote_first := found;
    select * into strict state from event_notice_private.accounts where user_id = caller for update;
    if not p_initialize_only or wrote_first then
      if cardinality(p_seen) > 0 then
        -- Keep the newest 2,048 distinct revisions in oldest-to-newest order.
        select array_agg(l.k order by l.last_pos) into state.seen
        from (select k, max(pos) as last_pos
              from unnest(state.seen || p_seen) with ordinality as s(k,pos)
              group by k order by max(pos) desc limit 2048) as l;
      end if;
      update event_notice_private.accounts
         set filter = coalesce(p_filter,state.filter),
             notify = coalesce(p_notify,state.notify),
             seen = state.seen
       where user_id = caller returning * into state;
    end if;
  end if;
  return jsonb_build_object('initialized', true, 'filter', state.filter, 'notify', state.notify, 'seen', state.seen);
end;
$$;
revoke all on function public.sync_event_notice_state(uuid,jsonb,boolean,text[],boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.sync_event_notice_state(uuid,jsonb,boolean,text[],boolean) to authenticated;