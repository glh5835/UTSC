-- P0 review candidate only. Do not apply without separate database authorization.
-- This migration creates NO cron, provider keys, public sender, or real-send mode.
-- The private schema is outside the project's exposed Data API schemas.
create schema weekly_private;
revoke all on schema weekly_private from public, anon, authenticated, service_role;

create table weekly_private.settings (
  singleton boolean primary key default true check (singleton),
  collection_enabled boolean not null default false,
  delivery_mode text not null default 'off' check (delivery_mode in ('off', 'dry_run'))
);
insert into weekly_private.settings (singleton) values (true);

create table weekly_private.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  locale text not null default 'en' check (locale in ('zh', 'en', 'fr')),
  consent_version text,
  consent_at timestamptz,
  -- Only a private digest of the address at consent time; never returned by RPC.
  -- Read and future claim must compare against the current verified auth address.
  verified_address_digest bytea,
  unsubscribed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (not enabled or (
    consent_version is not null and consent_version = 'weekly-v1' and consent_at is not null
    and verified_address_digest is not null and octet_length(verified_address_digest) = 32
  ))
);

create table weekly_private.consent_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event text not null check (event in ('opt_in','opt_out')),
  consent_version text,
  locale text not null check (locale in ('zh','en','fr')),
  occurred_at timestamptz not null default now()
);

create table weekly_private.issues (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique check (extract(isodow from week_start) = 1),
  dataset_version text not null,
  bundle_sha256 text not null check (bundle_sha256 ~ '^[0-9a-f]{64}$'),
  inventory_sha256 text not null check (inventory_sha256 ~ '^[0-9a-f]{64}$'),
  code_commit text not null check (code_commit ~ '^[0-9a-f]{40}$'),
  template_version text not null,
  created_at timestamptz not null default now()
);

-- Prevent replacement of already-issued source/template metadata even by a
-- later narrowly privileged writer. Operational state belongs in deliveries.
create function weekly_private.reject_issue_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  raise exception 'An issued weekly release is immutable' using errcode = '55000';
end;
$$;
revoke all on function weekly_private.reject_issue_update() from public, anon, authenticated, service_role;
create trigger weekly_issue_immutable
before update on weekly_private.issues
for each row execute function weekly_private.reject_issue_update();

create table weekly_private.deliveries (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references weekly_private.issues(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  locale text not null check (locale in ('zh','en','fr')),
  -- No stored email address or message body in the ledger.
  idempotency_key text generated always as ('weekly-' || id::text) stored unique,
  status text not null default 'planned'
    check (status in ('planned','claimed','retry','accepted','delivered','skipped','suppressed','unknown','failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  first_attempt_at timestamptz,
  outcome_unknown boolean not null default false,
  lease_until timestamptz,
  next_retry_at timestamptz,
  provider_id text,
  updated_at timestamptz not null default now(),
  unique (issue_id, user_id)
);
create unique index weekly_deliveries_provider_id_idx on weekly_private.deliveries(provider_id)
  where provider_id is not null;

create table weekly_private.unsubscribe_tokens (
  token_digest bytea primary key check (octet_length(token_digest) = 32),
  verified_address_digest bytea not null check (octet_length(verified_address_digest) = 32),
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table weekly_private.delivery_events (
  event_id text primary key,
  delivery_id uuid not null references weekly_private.deliveries(id) on delete cascade,
  event_kind text not null check (event_kind in ('accepted','delivered','bounced','complained','suppressed','failed')),
  occurred_at timestamptz not null
);

-- Defense in depth. There are no policies granting access to any API role.
alter table weekly_private.settings enable row level security;
alter table weekly_private.subscriptions enable row level security;
alter table weekly_private.consent_events enable row level security;
alter table weekly_private.issues enable row level security;
alter table weekly_private.deliveries enable row level security;
alter table weekly_private.unsubscribe_tokens enable row level security;
alter table weekly_private.delivery_events enable row level security;
revoke all on all tables in schema weekly_private from public, anon, authenticated, service_role;

create function weekly_private.address_digest(p_user_id uuid)
returns bytea language sql stable security definer set search_path = ''
as $$
  select pg_catalog.sha256(pg_catalog.convert_to(u.email, 'UTF8'))
  from auth.users u
  where u.id = p_user_id and u.email_confirmed_at is not null
    and u.email is not null and length(u.email) > 0
$$;
revoke all on function weekly_private.address_digest(uuid) from public, anon, authenticated, service_role;

-- A confirmed address change invalidates the old consent immediately; a future
-- recipient claim must independently recheck the currently confirmed address.
create function weekly_private.invalidate_address_consent()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.email is distinct from new.email or new.email_confirmed_at is null then
    update weekly_private.subscriptions
      set enabled = false, unsubscribed_at = now(), updated_at = now()
      where user_id = old.id and enabled;
    update weekly_private.deliveries set
      status = case when status = 'claimed' or outcome_unknown then 'unknown' else 'skipped' end,
      updated_at = now(), lease_until = null, next_retry_at = null
      where user_id = old.id and status in ('planned','claimed','retry');
  end if;
  return new;
end;
$$;
revoke all on function weekly_private.invalidate_address_consent() from public, anon, authenticated, service_role;
create trigger weekly_invalidate_address_consent
after update of email, email_confirmed_at on auth.users
for each row execute function weekly_private.invalidate_address_consent();

create function public.weekly_subscription_read()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  subscription weekly_private.subscriptions%rowtype;
  is_enabled boolean;
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into subscription from weekly_private.subscriptions where user_id = caller;
  is_enabled := coalesce(subscription.enabled and
    subscription.verified_address_digest = weekly_private.address_digest(caller), false);
  return jsonb_build_object('enabled', is_enabled, 'language', coalesce(subscription.locale, 'en'),
    'consent_version', subscription.consent_version,
    'collection_enabled', coalesce((select collection_enabled from weekly_private.settings where singleton), false));
end;
$$;

create function public.weekly_subscription_set_enabled(p_enabled boolean, p_locale text, p_consent_version text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  digest bytea;
  current_email text;
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_enabled is null or p_locale is null or p_locale not in ('zh','en','fr') then
    raise exception 'Invalid subscription preference' using errcode = '22023';
  end if;
  if p_enabled then
    -- Same lock order as auth.users updates; avoids racing a stale confirmed address.
    select u.email into current_email from auth.users u where u.id = caller for update;
    if current_email is null or (auth.jwt() ->> 'email') is distinct from current_email then
      raise exception 'Refresh your account before subscribing' using errcode = '42501';
    end if;
    if not exists (select 1 from weekly_private.settings where singleton and collection_enabled) then
      raise exception 'Subscription enrollment unavailable' using errcode = '42501';
    end if;
    digest := weekly_private.address_digest(caller);
    if digest is null or p_consent_version is distinct from 'weekly-v1' then
      raise exception 'Current consent and confirmed email required' using errcode = '42501';
    end if;
    insert into weekly_private.subscriptions
      (user_id, enabled, locale, consent_version, consent_at, verified_address_digest)
      values (caller, true, p_locale, p_consent_version, now(), digest)
    on conflict (user_id) do update set
      enabled = true, locale = excluded.locale, consent_version = excluded.consent_version,
      consent_at = excluded.consent_at, verified_address_digest = excluded.verified_address_digest,
      unsubscribed_at = null, updated_at = now();
    insert into weekly_private.consent_events(user_id,event,consent_version,locale)
      values (caller,'opt_in',p_consent_version,p_locale);
  else
    insert into weekly_private.subscriptions (user_id,enabled,locale,unsubscribed_at)
      values (caller,false,p_locale,now())
    on conflict (user_id) do update set enabled=false, unsubscribed_at=now(), updated_at=now();
    update weekly_private.deliveries set
      status = case when status = 'claimed' or outcome_unknown then 'unknown' else 'skipped' end,
      updated_at = now(), lease_until = null, next_retry_at = null
      where user_id = caller and status in ('planned','claimed','retry');
    insert into weekly_private.consent_events(user_id,event,locale)
      select caller,'opt_out',locale from weekly_private.subscriptions where user_id=caller;
  end if;
  return public.weekly_subscription_read();
end;
$$;

create function public.weekly_subscription_set_locale(p_locale text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_locale is null or p_locale not in ('zh','en','fr') then
    raise exception 'Invalid locale' using errcode = '22023';
  end if;
  insert into weekly_private.subscriptions(user_id,locale) values(caller,p_locale)
  on conflict (user_id) do update set locale=excluded.locale, updated_at=now();
  return public.weekly_subscription_read();
end;
$$;

revoke all on function public.weekly_subscription_read() from public, anon, authenticated, service_role;
revoke all on function public.weekly_subscription_set_enabled(boolean,text,text) from public, anon, authenticated, service_role;
revoke all on function public.weekly_subscription_set_locale(text) from public, anon, authenticated, service_role;
grant execute on function public.weekly_subscription_read() to authenticated;
grant execute on function public.weekly_subscription_set_enabled(boolean,text,text) to authenticated;
grant execute on function public.weekly_subscription_set_locale(text) to authenticated;
