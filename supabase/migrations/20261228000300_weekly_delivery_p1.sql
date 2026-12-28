-- P1 migration SOURCE ONLY: apply solely after separate database authorization.
-- No schedule is registered, no external call is made upon migration, no provider
-- key is stored. Owner must explicitly approve release, environment, allowlist,
-- limits and live mode. Edge also requires its independently managed enable gate.
alter table weekly_private.settings drop constraint settings_delivery_mode_check;
alter table weekly_private.settings
  add constraint settings_delivery_mode_check check (delivery_mode in ('off','dry_run','live')),
  add column target text check (target in ('staging','production')),
  add column live_enabled boolean not null default false,
  add column sender text,
  add column site_origin text,
  add column supabase_origin text,
  add column unsubscribe_origin text,
  add column runner_endpoint text,
  add column max_attempts_per_issue integer not null default 10 check (max_attempts_per_issue between 1 and 50),
  add column max_attempts_per_day integer not null default 10 check (max_attempts_per_day between 1 and 50),
  add constraint weekly_live_requires_target check (not live_enabled or (
    target is not null and sender is not null and site_origin is not null and supabase_origin is not null
    and unsubscribe_origin is not null and runner_endpoint is not null));
-- Only the database owner may add grants, configure environment or allowlist.
create table weekly_private.allowlist (
  user_id uuid primary key references auth.users(id) on delete cascade,
  verified_address_digest bytea not null check (octet_length(verified_address_digest)=32),
  approved_at timestamptz not null default now()
);
create table weekly_private.approved_releases (
  id uuid primary key default gen_random_uuid(),
  target text not null check(target in ('staging','production')),
  week_start date not null check(extract(isodow from week_start)=1),
  dataset_version text not null check (dataset_version ~ '^[0-9A-Za-z._-]{1,100}$'),
  bundle_sha256 text not null check(bundle_sha256 ~ '^[0-9a-f]{64}$'),
  inventory_sha256 text not null check(inventory_sha256 ~ '^[0-9a-f]{64}$'),
  code_commit text not null check(code_commit ~ '^[0-9a-f]{40}$'),
  contract_commit text not null check(contract_commit ~ '^[0-9a-f]{40}$'),
  schema_sha256s jsonb not null check(jsonb_typeof(schema_sha256s)='object'),
  posting_from date not null,
  posting_to date not null,
  site_origin text not null check(site_origin ~ '^https://[A-Za-z0-9.-]+$'),
  supabase_origin text not null check(supabase_origin ~ '^https://[A-Za-z0-9.-]+$'),
  artifact_url text not null,
  template_version text not null check (template_version ~ '^[0-9A-Za-z._-]{1,100}$'),
  sender text not null check(length(sender) between 1 and 256),
  unsubscribe_origin text not null,
  approval_reference text not null check(length(approval_reference) between 1 and 1000),
  approved_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique(target,week_start),
  check (posting_from<=week_start and posting_to>=week_start+6),
  check (artifact_url=site_origin || '/releases/' || dataset_version || '-' || bundle_sha256 || '/bundle.json'),
  check (unsubscribe_origin=supabase_origin || '/functions/v1/weekly-unsubscribe')
);
create function weekly_private.require_approved_immutable()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if tg_op='DELETE' then raise exception 'Approved weekly release cannot be deleted' using errcode='55000'; end if;
  if (to_jsonb(new)-'revoked_at') is distinct from (to_jsonb(old)-'revoked_at')
    or old.revoked_at is not null or new.revoked_at is null then
    raise exception 'Approved weekly release is immutable; may only revoke once' using errcode='55000';
  end if;
  return new;
end;
$$;
create trigger weekly_approved_release_immutable before update or delete
on weekly_private.approved_releases for each row execute function weekly_private.require_approved_immutable();

-- Once consumed, the ticket row is a short-lived run scoped to that approved release.
create table weekly_private.runner_tickets (
  run_id uuid primary key default gen_random_uuid(),
  ticket_digest bytea not null unique check(octet_length(ticket_digest)=32),
  approved_release_id uuid not null references weekly_private.approved_releases(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  run_expires_at timestamptz,
  mode text check(mode in ('dry_run','live'))
);
alter table weekly_private.issues
  add column approved_release_id uuid unique references weekly_private.approved_releases(id);
-- Existing P0 rows, if any, have no P1 pin and will never be eligible for delivery.
alter table weekly_private.deliveries
  add column lease_id uuid,
  add column lease_run_id uuid references weekly_private.runner_tickets(run_id),
  add column authorized_at timestamptz,
  add column verified_address_digest bytea check(octet_length(verified_address_digest)=32),
  add column consent_at timestamptz,
  -- Private exact serialized provider body; required for byte-identical retries.
  -- Contains address and unsubscribe link. Never return except an authorized sender.
  add column payload_text text,
  add column payload_sha256 text check(payload_sha256 ~ '^[0-9a-f]{64}$');
create table weekly_private.suppressions (
  verified_address_digest bytea primary key check(octet_length(verified_address_digest)=32),
  reason text not null check(reason in ('bounced','complained','suppressed')),
  occurred_at timestamptz not null
);
create table weekly_private.issue_budget (
  issue_id uuid primary key references weekly_private.issues(id),
  attempts integer not null default 0 check(attempts >= 0)
);
create table weekly_private.day_budget (
  utc_day date primary key,
  attempts integer not null default 0 check(attempts >= 0)
);
alter table weekly_private.allowlist enable row level security;
alter table weekly_private.approved_releases enable row level security;
alter table weekly_private.runner_tickets enable row level security;
alter table weekly_private.suppressions enable row level security;
alter table weekly_private.issue_budget enable row level security;
alter table weekly_private.day_budget enable row level security;
revoke all on all tables in schema weekly_private from public,anon,authenticated,service_role;
revoke all on function weekly_private.require_approved_immutable() from public,anon,authenticated,service_role;

create function weekly_private.target_week()
returns date language sql stable set search_path=''
as $$ select date_trunc('week',timezone('America/Toronto',now()))::date-7 $$;
revoke all on function weekly_private.target_week() from public,anon,authenticated,service_role;

-- Toronto Monday 10:00 inclusive through Wednesday 10:00 exclusive.
-- Explicit timestamp input permits deterministic DST tests without changing the system clock.
create function weekly_private.in_dispatch_window(p_now timestamptz)
returns boolean language sql stable set search_path=''
as $$
select coalesce((extract(isodow from timezone('America/Toronto',p_now))=1
        and timezone('America/Toronto',p_now)::time>=time '10:00')
    or extract(isodow from timezone('America/Toronto',p_now))=2
    or (extract(isodow from timezone('America/Toronto',p_now))=3
        and timezone('America/Toronto',p_now)::time<time '10:00'),false)
$$;
revoke all on function weekly_private.in_dispatch_window(timestamptz) from public,anon,authenticated,service_role;

create function weekly_private.approved_context(p_release weekly_private.approved_releases)
returns jsonb language sql stable set search_path=''
as $$
select jsonb_build_object(
  'target',p_release.target,'week_start',p_release.week_start,
  'dataset_version',p_release.dataset_version,'bundle_sha256',p_release.bundle_sha256,
  'inventory_sha256',p_release.inventory_sha256,'code_commit',p_release.code_commit,
  'contract_commit',p_release.contract_commit,'schema_sha256s',p_release.schema_sha256s,
  'posting_from',p_release.posting_from,'posting_to',p_release.posting_to,
  'site_origin',p_release.site_origin,'supabase_origin',p_release.supabase_origin,
  'artifact_url',p_release.artifact_url,'template_version',p_release.template_version,
  'sender',p_release.sender,'unsubscribe_origin',p_release.unsubscribe_origin)
$$;
revoke all on function weekly_private.approved_context(weekly_private.approved_releases) from public,anon,authenticated,service_role;

create function weekly_private.release_allowed(p_release weekly_private.approved_releases, p_mode text)
returns boolean language sql security definer set search_path=''
as $$
select coalesce(p_release.revoked_at is null
  and weekly_private.in_dispatch_window(clock_timestamp())
  and p_release.week_start=weekly_private.target_week()
  and p_release.posting_from<=p_release.week_start and p_release.posting_to>=p_release.week_start+6
  and (select count(*) from jsonb_each_text(p_release.schema_sha256s))=9
  and not exists(select 1 from jsonb_each_text(p_release.schema_sha256s) kv
    where kv.key not in ('bundle','common','manifest','market-job','skill','course','resource','opportunity','organizer')
      or kv.value !~ '^[0-9a-f]{64}$')
  and exists(select 1 from weekly_private.settings s where s.singleton
    and s.target=p_release.target and s.delivery_mode=p_mode and p_mode in ('dry_run','live')
    and s.site_origin=p_release.site_origin and s.supabase_origin=p_release.supabase_origin
    and s.sender=p_release.sender and s.unsubscribe_origin=p_release.unsubscribe_origin
    and s.runner_endpoint=s.supabase_origin || '/functions/v1/weekly-dispatch'
    and (p_mode='dry_run' or (s.live_enabled and s.collection_enabled))
  ),false)
$$;
revoke all on function weekly_private.release_allowed(weekly_private.approved_releases,text) from public,anon,authenticated,service_role;

-- Manually invoke only after separate scheduling/deployment approval. The single-use
-- random ticket is the only bearer sent in pg_net; no database/service/provider key.
-- Dynamic statement avoids requiring pg_net just to apply this local schema.
create function weekly_private.trigger_runner()
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  s weekly_private.settings%rowtype;
  r weekly_private.approved_releases%rowtype;
  token text;
  run uuid;
begin
  select * into s from weekly_private.settings where singleton for update;
  if s.delivery_mode not in ('dry_run','live') then return null; end if;
  select * into r from weekly_private.approved_releases
    where target=s.target and week_start=weekly_private.target_week();
  if not found or not weekly_private.release_allowed(r,s.delivery_mode) then return null; end if;
  -- Avoid multiple tickets while a previous short run remains active.
  if exists(select 1 from weekly_private.runner_tickets t where t.approved_release_id=r.id
    and ((t.consumed_at is null and t.expires_at>now()) or t.run_expires_at>now())) then return null; end if;
  token := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  insert into weekly_private.runner_tickets(ticket_digest,approved_release_id,expires_at)
    values(sha256(convert_to(token,'UTF8')),r.id,now()+interval '90 seconds') returning run_id into run;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 90000)'
    using s.runner_endpoint, jsonb_build_object('ticket',token),
    jsonb_build_object('Content-Type','application/json');
  return run;
end;
$$;
revoke all on function weekly_private.trigger_runner() from public,anon,authenticated,service_role;

create function public.weekly_runner_context(p_ticket_digest text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare t weekly_private.runner_tickets%rowtype; r weekly_private.approved_releases%rowtype;
  s weekly_private.settings%rowtype; issue uuid;
begin
  if p_ticket_digest is null or p_ticket_digest !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into s from weekly_private.settings where singleton for update;
  select * into t from weekly_private.runner_tickets where ticket_digest=decode(p_ticket_digest,'hex')
    for update;
  if not found or t.consumed_at is not null or t.expires_at<=now() then return null; end if;
  select * into r from weekly_private.approved_releases where id=t.approved_release_id for share;
  if not found or not weekly_private.release_allowed(r,s.delivery_mode) then return null; end if;
  select id into issue from weekly_private.issues where week_start=r.week_start and approved_release_id=r.id;
  if issue is null and exists(select 1 from weekly_private.issues where week_start=r.week_start) then return null; end if;
  update weekly_private.runner_tickets set consumed_at=now(),run_expires_at=now()+interval '5 minutes',mode=s.delivery_mode
    where run_id=t.run_id;
  return weekly_private.approved_context(r) || jsonb_build_object('run_id',t.run_id,'mode',s.delivery_mode,'issue_id',issue);
end;
$$;

create function weekly_private.live_release(p_run_id uuid)
returns weekly_private.approved_releases language plpgsql security definer set search_path=''
as $$
declare r weekly_private.approved_releases%rowtype;
begin
  select a.* into r from weekly_private.runner_tickets t join weekly_private.approved_releases a ON a.id=t.approved_release_id
    where t.run_id=p_run_id and t.consumed_at is not null and t.run_expires_at>now() and t.mode='live' for share of a;
  if not found or not weekly_private.release_allowed(r,'live') then
    raise exception 'Weekly live gate closed' using errcode='42501';
  end if;
  return r;
end;
$$;
revoke all on function weekly_private.live_release(uuid) from public,anon,authenticated,service_role;

create function public.weekly_issue_register(p_run_id uuid,p_release jsonb)
returns uuid language plpgsql security definer set search_path=''
as $$
declare r weekly_private.approved_releases%rowtype; issue uuid;
begin
  perform 1 from weekly_private.settings where singleton for update;
  r := weekly_private.live_release(p_run_id);
  if p_release is distinct from weekly_private.approved_context(r) then
    raise exception 'Issue does not match approved release' using errcode='22023';
  end if;
  insert into weekly_private.issues(week_start,dataset_version,bundle_sha256,inventory_sha256,code_commit,template_version,approved_release_id)
    values(r.week_start,r.dataset_version,r.bundle_sha256,r.inventory_sha256,r.code_commit,r.template_version,r.id)
    on conflict(week_start) do nothing;
  select id into issue from weekly_private.issues where week_start=r.week_start and approved_release_id=r.id;
  if issue is null then raise exception 'Existing weekly-issue pin mismatch' using errcode='55000'; end if;
  return issue;
end;
$$;

create function weekly_private.live_issue(p_run_id uuid,p_issue_id uuid)
returns weekly_private.approved_releases language plpgsql security definer set search_path=''
as $$
declare r weekly_private.approved_releases%rowtype;
begin
  r := weekly_private.live_release(p_run_id);
  if not exists(select 1 from weekly_private.issues where id=p_issue_id and approved_release_id=r.id) then
    raise exception 'Invalid run/issue scope' using errcode='42501';
  end if;
  return r;
end;
$$;
revoke all on function weekly_private.live_issue(uuid,uuid) from public,anon,authenticated,service_role;

create function public.weekly_candidates(p_run_id uuid,p_issue_id uuid,p_limit integer)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare output jsonb;
begin
  perform weekly_private.live_issue(p_run_id,p_issue_id);
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'Invalid candidate limit'; end if;
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into output from (
    select u.id as user_id,u.email as address,s.locale
    from weekly_private.subscriptions s join auth.users u on u.id=s.user_id
    join weekly_private.allowlist a on a.user_id=u.id
    join weekly_private.issues i on i.id=p_issue_id
    where s.enabled and s.consent_version='weekly-v1' and s.consent_at<=i.created_at
      and u.email_confirmed_at is not null and u.email is not null
      and s.verified_address_digest=sha256(convert_to(u.email,'UTF8'))
      and a.verified_address_digest=s.verified_address_digest
      and not exists(select 1 from weekly_private.suppressions where verified_address_digest=s.verified_address_digest)
      and not exists(select 1 from weekly_private.deliveries d where d.issue_id=p_issue_id and d.user_id=u.id)
    order by u.id limit p_limit
  ) x;
  return output;
end;
$$;

alter table weekly_private.deliveries add column completed_at timestamptz,
  add column payload_purged_at timestamptz;

-- Upgrade eligibility/RPC source only; runtime must verify approved raw bytes
-- and schemas before issue_register. This DB layer binds the exact frozen body.
create function public.weekly_delivery_enqueue(
  p_run_id uuid,p_issue_id uuid,p_user_id uuid,p_delivery_id uuid,
  p_payload_text text,p_payload_sha256 text,p_token_digest text,p_expires_at timestamptz,p_locale text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  r weekly_private.approved_releases%rowtype;
  i weekly_private.issues%rowtype;
  s weekly_private.subscriptions%rowtype;
  u auth.users%rowtype;
  payload jsonb;
  prefix text;
  token text;
  unsubscribe_url text;
  existing weekly_private.deliveries%rowtype;
begin
  perform 1 from weekly_private.settings where singleton for update;
  r := weekly_private.live_issue(p_run_id,p_issue_id);
  select * into i from weekly_private.issues where id=p_issue_id;
  select * into u from auth.users where id=p_user_id for update;
  if not found or u.email_confirmed_at is null or u.email is null then return null; end if;
  select * into s from weekly_private.subscriptions where user_id=p_user_id for update;
  if not found or not s.enabled or s.consent_version<>'weekly-v1' or s.consent_at>i.created_at
    or s.verified_address_digest is distinct from sha256(convert_to(u.email,'UTF8'))
    or not exists(select 1 from weekly_private.allowlist a where a.user_id=p_user_id
      and a.verified_address_digest=s.verified_address_digest)
    or exists(select 1 from weekly_private.suppressions where verified_address_digest=s.verified_address_digest) then
    return null;
  end if;
  select * into existing from weekly_private.deliveries where issue_id=p_issue_id and user_id=p_user_id;
  if found then
    -- Existing immutable content wins. No replacement from a new locale/token.
    if existing.id=p_delivery_id and existing.payload_text=p_payload_text and existing.payload_sha256=p_payload_sha256
      then return existing.id; end if;
    return null;
  end if;
  -- Refuse stale-rendered candidate language; after enqueue the payload stays frozen.
  if p_locale is distinct from s.locale then return null; end if;
  if p_delivery_id is null or p_payload_text is null or octet_length(p_payload_text)>262144
    or p_payload_sha256 is null or p_payload_sha256 !~ '^[0-9a-f]{64}$'
    or encode(sha256(convert_to(p_payload_text,'UTF8')),'hex')<>p_payload_sha256
    or p_token_digest is null or p_token_digest !~ '^[0-9a-f]{64}$'
    or p_expires_at is null or p_expires_at<now()+interval '60 days'
    or p_expires_at>now()+interval '365 days' then return null; end if;
  payload:=p_payload_text::jsonb;
  if jsonb_typeof(payload)<>'object'
    or (select count(*) from json_each(p_payload_text::json)) <> (select count(*) from jsonb_object_keys(payload))
    or exists(select 1 from jsonb_object_keys(payload) k where k not in ('from','to','subject','html','text','headers','tags'))
    or payload->'from' is distinct from to_jsonb(r.sender)
    or payload->'to' is distinct from jsonb_build_array(u.email)
    or jsonb_typeof(payload->'subject') is distinct from 'string'
    or length(payload->>'subject') not between 1 and 300
    or (payload->>'subject') ~ '[\r\n]'
    or jsonb_typeof(payload->'html') is distinct from 'string'
    or jsonb_typeof(payload->'text') is distinct from 'string'
    or jsonb_typeof(payload->'headers') is distinct from 'object'
    or (select count(*) from json_each(p_payload_text::json->'headers')) <> 2
    or payload->'headers'->>'List-Unsubscribe-Post' is distinct from 'List-Unsubscribe=One-Click'
    or payload->'tags' is distinct from jsonb_build_array(jsonb_build_object('name','delivery_id','value',p_delivery_id::text))
    then return null; end if;
  prefix:='<' || r.unsubscribe_origin || '?token=';
  if not coalesce(starts_with(payload->'headers'->>'List-Unsubscribe',prefix),false)
    or right(payload->'headers'->>'List-Unsubscribe',1)<>'>' then return null; end if;
  token:=substring(payload->'headers'->>'List-Unsubscribe' from length(prefix)+1
    for length(payload->'headers'->>'List-Unsubscribe')-length(prefix)-1);
  if token is null or token !~ '^[0-9a-f]{64}$'
    or encode(sha256(convert_to(token,'UTF8')),'hex')<>p_token_digest then return null; end if;
  unsubscribe_url:=r.unsubscribe_origin || '?token=' || token;
  if position(unsubscribe_url in (payload->>'html'))=0 or position(unsubscribe_url in (payload->>'text'))=0
    then return null; end if;
  insert into weekly_private.deliveries(id,issue_id,user_id,locale,verified_address_digest,consent_at,payload_text,payload_sha256)
    values(p_delivery_id,p_issue_id,p_user_id,s.locale,s.verified_address_digest,s.consent_at,p_payload_text,p_payload_sha256);
  insert into weekly_private.unsubscribe_tokens(token_digest,verified_address_digest,user_id,expires_at)
    values(decode(p_token_digest,'hex'),s.verified_address_digest,p_user_id,p_expires_at);
  return p_delivery_id;
end;
$$;

create function weekly_private.currently_eligible(p_delivery weekly_private.deliveries)
returns boolean language sql security definer set search_path=''
as $$
select exists (
  select 1 from weekly_private.subscriptions s join auth.users u on u.id=s.user_id
  join weekly_private.allowlist a on a.user_id=u.id
  join weekly_private.issues i on i.id=p_delivery.issue_id
  where s.user_id=p_delivery.user_id and s.enabled and s.consent_version='weekly-v1'
    and s.consent_at=p_delivery.consent_at and s.consent_at<=i.created_at
    and u.email_confirmed_at is not null and u.email is not null
    and s.verified_address_digest=sha256(convert_to(u.email,'UTF8'))
    and s.verified_address_digest=p_delivery.verified_address_digest
    and a.verified_address_digest=s.verified_address_digest
    and not exists(select 1 from weekly_private.suppressions where verified_address_digest=s.verified_address_digest)
    and p_delivery.payload_text is not null and p_delivery.payload_sha256 is not null
)
$$;
revoke all on function weekly_private.currently_eligible(weekly_private.deliveries) from public,anon,authenticated,service_role;

create function public.weekly_delivery_claim(p_run_id uuid,p_issue_id uuid,p_limit integer)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare output jsonb;
begin
  perform 1 from weekly_private.settings where singleton for update;
  perform weekly_private.live_issue(p_run_id,p_issue_id);
  if p_limit is null or p_limit not between 1 and 20 then raise exception 'Invalid claim limit'; end if;
  -- Conservative margin: never retry after provider's 24-hour idempotency window.
  update weekly_private.deliveries
    set status='unknown',lease_until=null,next_retry_at=null,updated_at=now()
    where issue_id=p_issue_id and status in ('retry','claimed') and first_attempt_at<=now()-interval '23 hours 55 minutes'
      and (lease_until is null or lease_until<=now());
  update weekly_private.deliveries set status='unknown',lease_until=null,next_retry_at=null,updated_at=now()
    where issue_id=p_issue_id and status='claimed' and attempt_count>=5 and lease_until<=now()
      and authorized_at is not null;
  with picked as (
    select d.id from weekly_private.deliveries d
    where d.issue_id=p_issue_id and d.attempt_count<5 and weekly_private.currently_eligible(d)
      and (d.first_attempt_at is null or d.first_attempt_at>now()-interval '23 hours 55 minutes')
      and ((d.status='planned')
        or (d.status='retry' and d.next_retry_at<=now())
        or (d.status='claimed' and d.lease_until<=now()))
    order by d.id limit p_limit for update skip locked
  ), claimed as (
    update weekly_private.deliveries d set
      outcome_unknown=d.outcome_unknown or (d.status='claimed' and d.authorized_at is not null),
      status='claimed',lease_id=gen_random_uuid(),lease_run_id=p_run_id,
      lease_until=now()+interval '90 seconds',authorized_at=null,completed_at=null,
      next_retry_at=null,updated_at=now()
    from picked where d.id=picked.id returning d.id as delivery_id,d.lease_id
  )
  select coalesce(jsonb_agg(to_jsonb(claimed)),'[]'::jsonb) into output from claimed;
  return output;
end;
$$;

create function public.weekly_delivery_authorize(p_run_id uuid,p_delivery_id uuid,p_lease_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare d weekly_private.deliveries%rowtype; conf weekly_private.settings%rowtype;
  issue_count integer; daily_count integer; day date := timezone('UTC',now())::date;
begin
  select * into conf from weekly_private.settings where singleton for update;
  select * into d from weekly_private.deliveries where id=p_delivery_id;
  if not found then return null; end if;
  perform weekly_private.live_issue(p_run_id,d.issue_id);
  -- Same lock order as auth change/opt-out: account, then subscription, then delivery.
  perform 1 from auth.users where id=d.user_id for update;
  if not found then return null; end if;
  perform 1 from weekly_private.subscriptions where user_id=d.user_id for update;
  if not found then return null; end if;
  select * into d from weekly_private.deliveries where id=p_delivery_id for update;
  if not found or d.status<>'claimed' or d.lease_id is distinct from p_lease_id
    or d.lease_run_id is distinct from p_run_id or d.lease_until<=now() or d.authorized_at is not null then return null; end if;
  if not weekly_private.currently_eligible(d)
    or d.attempt_count>=5
    or (d.first_attempt_at is not null and d.first_attempt_at<=now()-interval '23 hours 55 minutes') then
    update weekly_private.deliveries set status=case when outcome_unknown then 'unknown' else 'skipped' end,
      lease_until=null,updated_at=now() where id=d.id;
    return null;
  end if;
  -- Independently verify frozen serialized bytes before returning them to the sender.
  if encode(sha256(convert_to(d.payload_text,'UTF8')),'hex') is distinct from d.payload_sha256 then
    update weekly_private.deliveries set status='unknown',lease_until=null,updated_at=now() where id=d.id;
    return null;
  end if;
  insert into weekly_private.issue_budget(issue_id) values(d.issue_id) on conflict do nothing;
  insert into weekly_private.day_budget(utc_day) values(day) on conflict do nothing;
  select attempts into issue_count from weekly_private.issue_budget where issue_id=d.issue_id;
  select attempts into daily_count from weekly_private.day_budget where utc_day=day;
  if issue_count>=conf.max_attempts_per_issue or daily_count>=conf.max_attempts_per_day then
    update weekly_private.deliveries set status=case when outcome_unknown then 'unknown' else 'skipped' end,
      lease_until=null,updated_at=now() where id=d.id;
    return null;
  end if;
  update weekly_private.issue_budget set attempts=attempts+1 where issue_id=d.issue_id;
  update weekly_private.day_budget set attempts=attempts+1 where utc_day=day;
  update weekly_private.deliveries set attempt_count=attempt_count+1,
    first_attempt_at=coalesce(first_attempt_at,now()),authorized_at=now(),
    lease_until=now()+interval '120 seconds',updated_at=now()
    where id=d.id returning * into d;
  -- Only this one transaction returns payload. A repeated authorize of same lease is null.
  return jsonb_build_object('delivery_id',d.id,'lease_id',d.lease_id,
    'payload_text',d.payload_text,'payload_sha256',d.payload_sha256,
    'idempotency_key',d.idempotency_key,'attempt_count',d.attempt_count,'first_attempt_at',d.first_attempt_at);
end;
$$;

create function public.weekly_delivery_complete(
  p_run_id uuid,p_delivery_id uuid,p_lease_id uuid,p_outcome text,p_provider_id text,p_retry_after_seconds integer)
returns text language plpgsql security definer set search_path=''
as $$
declare d weekly_private.deliveries%rowtype; next_status text; retry_at timestamptz; ambiguous boolean;
begin
  -- Completion records an authorization already made, even after OFF, expiry or opt-out.
  -- It cannot authorize another request. No live-gate check here.
  select * into d from weekly_private.deliveries where id=p_delivery_id for update;
  if not found or d.lease_id is distinct from p_lease_id or d.lease_run_id is distinct from p_run_id
    or d.authorized_at is null then return null; end if;
  if d.completed_at is not null then return d.status; end if;
  if d.status in ('accepted','delivered','suppressed') or (d.status='failed' and d.provider_id is not null) then
    update weekly_private.deliveries set completed_at=now(),lease_until=null,updated_at=now() where id=d.id;
    return d.status;
  end if;
  if p_outcome is null or p_outcome not in ('accepted','rate-limited','ambiguous','permanent-rejection') then
    raise exception 'Invalid provider outcome' using errcode='22023';
  end if;
  ambiguous:=d.outcome_unknown or p_outcome='ambiguous';
  if p_outcome='accepted' then
    if p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9_-]{1,128}$'
       or (d.provider_id is not null and d.provider_id<>p_provider_id) then
      next_status:='unknown'; ambiguous:=true;
    else
      next_status:='accepted'; ambiguous:=false;
    end if;
  elsif d.status<>'claimed' or not weekly_private.currently_eligible(d) then
    -- Pending send was revoked. Never queue again via completion.
    next_status:=case when ambiguous then 'unknown' else 'skipped' end;
  elsif p_outcome='permanent-rejection' then
    next_status:=case when ambiguous then 'unknown' else 'failed' end;
  else
    retry_at:=now()+make_interval(secs=>greatest(1,coalesce(p_retry_after_seconds,
      (60 * power(2,greatest(d.attempt_count-1,0)))::integer)));
    if d.attempt_count>=5 or retry_at>=d.first_attempt_at+interval '23 hours 55 minutes' then
      next_status:=case when ambiguous then 'unknown' else 'failed' end;
      retry_at:=null;
    else next_status:='retry'; end if;
  end if;
  update weekly_private.deliveries set status=next_status,outcome_unknown=ambiguous,
    provider_id=case when next_status='accepted' then p_provider_id else provider_id end,
    next_retry_at=retry_at,lease_until=null,completed_at=now(),updated_at=now() where id=d.id;
  return next_status;
end;
$$;

-- GET confirmation uses check only; callers must POST to perform opt-out.
create function public.weekly_unsubscribe_check(p_token_digest text)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
  if p_token_digest is null or p_token_digest !~ '^[0-9a-f]{64}$' then return false; end if;
  return exists(select 1 from weekly_private.unsubscribe_tokens t
    where t.token_digest=decode(p_token_digest,'hex') and t.expires_at>now()
      and t.verified_address_digest=weekly_private.address_digest(t.user_id));
end;
$$;

create function public.weekly_unsubscribe_post(p_token_digest text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare token weekly_private.unsubscribe_tokens%rowtype; prior weekly_private.subscriptions%rowtype;
  address text; confirmed timestamptz;
begin
  if p_token_digest is null or p_token_digest !~ '^[0-9a-f]{64}$' then return false; end if;
  select * into token from weekly_private.unsubscribe_tokens where token_digest=decode(p_token_digest,'hex');
  if not found or token.expires_at<=now() then return false; end if;
  select u.email,u.email_confirmed_at into address,confirmed from auth.users u where u.id=token.user_id for update;
  if not found or address is null or confirmed is null
    or token.verified_address_digest is distinct from sha256(convert_to(address,'UTF8')) then return false; end if;
  select * into prior from weekly_private.subscriptions where user_id=token.user_id for update;
  if not found then return true; end if;
  if prior.enabled then
    update weekly_private.subscriptions set enabled=false,unsubscribed_at=now(),updated_at=now() where user_id=token.user_id;
    insert into weekly_private.consent_events(user_id,event,consent_version,locale)
      values(token.user_id,'opt_out',prior.consent_version,prior.locale);
  end if;
  update weekly_private.deliveries set
    status=case when authorized_at is not null or outcome_unknown then 'unknown' else 'skipped' end,
    lease_until=null,next_retry_at=null,updated_at=now()
    where user_id=token.user_id and status in ('planned','claimed','retry');
  return true;
end;
$$;

-- Only invoke after Edge validates raw webhook signature and timestamp. This
-- transaction verifies provider id + optional delivery tag and event id.
create function public.weekly_delivery_webhook(p_event_id text,p_delivery_id uuid,p_provider_id text,p_kind text,p_occurred_at timestamptz)
returns boolean language plpgsql security definer set search_path=''
as $$
declare d weekly_private.deliveries%rowtype; existing weekly_private.delivery_events%rowtype;
begin
  if p_event_id is null or length(p_event_id) not between 1 and 256 or p_event_id !~ '^[a-zA-Z0-9_.-]+$'
    or p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9_-]{1,128}$'
    or p_kind is null or p_kind not in ('accepted','delivered','bounced','complained','suppressed','failed')
    or p_occurred_at is null or p_occurred_at>now()+interval '10 minutes' then return false; end if;
  select * into d from weekly_private.deliveries
    where provider_id=p_provider_id or (p_delivery_id is not null and id=p_delivery_id)
    order by (provider_id=p_provider_id) desc nulls last limit 1;
  if not found or (p_delivery_id is not null and d.id<>p_delivery_id)
    or (d.provider_id is not null and d.provider_id<>p_provider_id) or d.first_attempt_at is null then return false; end if;
  -- Serialize with account change/opt-out and authorize without regressing status.
  perform 1 from auth.users where id=d.user_id for update;
  if not found then return false; end if;
  perform 1 from weekly_private.subscriptions where user_id=d.user_id for update;
  select * into d from weekly_private.deliveries where id=d.id for update;
  if not found or (d.provider_id is not null and d.provider_id<>p_provider_id) or d.first_attempt_at is null
    or p_occurred_at<d.first_attempt_at-interval '5 minutes' then return false; end if;
  select * into existing from weekly_private.delivery_events where event_id=p_event_id;
  if found then return existing.delivery_id=d.id and existing.event_kind=p_kind; end if;
  insert into weekly_private.delivery_events(event_id,delivery_id,event_kind,occurred_at)
    values(p_event_id,d.id,p_kind,p_occurred_at) on conflict do nothing;
  if not found then return false; end if;
  if p_kind in ('bounced','complained','suppressed') then
    insert into weekly_private.suppressions(verified_address_digest,reason,occurred_at)
      values(d.verified_address_digest,p_kind,p_occurred_at)
      on conflict(verified_address_digest) do nothing;
    update weekly_private.deliveries set status='suppressed',provider_id=p_provider_id,
      lease_until=null,next_retry_at=null,updated_at=now() where id=d.id;
    update weekly_private.deliveries set
      status=case when authorized_at is not null or outcome_unknown then 'unknown' else 'skipped' end,
      lease_until=null,next_retry_at=null,updated_at=now()
      where verified_address_digest=d.verified_address_digest and id<>d.id
        and status in ('planned','claimed','retry');
  else
    update weekly_private.deliveries set provider_id=p_provider_id,status=case
      when status='suppressed' then status
      when p_kind='delivered' then 'delivered'
      when status='delivered' then status
      when status='failed' then status
      when p_kind='accepted' then 'accepted'
      else 'failed' end, lease_until=null,next_retry_at=null,updated_at=now()
      where id=d.id;
  end if;
  return true;
end;
$$;

-- Owner-only manual maintenance source; NOT registered with cron.
-- Retain payload bytes throughout possible retry / active lease. Purge only a
-- terminal body after a full day of inactivity; preserve hash, IDs, state,
-- event ledger, hashed unsubscribe tokens and consent records.
create function weekly_private.purge_terminal_payloads()
returns integer language plpgsql security definer set search_path=''
as $$
declare removed integer;
begin
  update weekly_private.deliveries set payload_text=null,payload_purged_at=now()
    where payload_text is not null
      and status in ('accepted','delivered','skipped','suppressed','unknown','failed')
      and (lease_until is null or lease_until<=now())
      and greatest(updated_at,coalesce(authorized_at,updated_at),coalesce(completed_at,updated_at))
        <=now()-interval '24 hours';
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function weekly_private.purge_terminal_payloads() from public,anon,authenticated,service_role;

-- Explicit service-only RPC grants. No API role has direct table/schema access.
revoke all on function public.weekly_runner_context(text) from public,anon,authenticated,service_role;
revoke all on function public.weekly_issue_register(uuid,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.weekly_candidates(uuid,uuid,integer) from public,anon,authenticated,service_role;
revoke all on function public.weekly_delivery_enqueue(uuid,uuid,uuid,uuid,text,text,text,timestamptz,text) from public,anon,authenticated,service_role;
revoke all on function public.weekly_delivery_claim(uuid,uuid,integer) from public,anon,authenticated,service_role;
revoke all on function public.weekly_delivery_authorize(uuid,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.weekly_delivery_complete(uuid,uuid,uuid,text,text,integer) from public,anon,authenticated,service_role;
revoke all on function public.weekly_unsubscribe_check(text) from public,anon,authenticated,service_role;
revoke all on function public.weekly_unsubscribe_post(text) from public,anon,authenticated,service_role;
revoke all on function public.weekly_delivery_webhook(text,uuid,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.weekly_runner_context(text) to service_role;
grant execute on function public.weekly_issue_register(uuid,jsonb) to service_role;
grant execute on function public.weekly_candidates(uuid,uuid,integer) to service_role;
grant execute on function public.weekly_delivery_enqueue(uuid,uuid,uuid,uuid,text,text,text,timestamptz,text) to service_role;
grant execute on function public.weekly_delivery_claim(uuid,uuid,integer) to service_role;
grant execute on function public.weekly_delivery_authorize(uuid,uuid,uuid) to service_role;
grant execute on function public.weekly_delivery_complete(uuid,uuid,uuid,text,text,integer) to service_role;
grant execute on function public.weekly_unsubscribe_check(text) to service_role;
grant execute on function public.weekly_unsubscribe_post(text) to service_role;
grant execute on function public.weekly_delivery_webhook(text,uuid,text,text,timestamptz) to service_role;
