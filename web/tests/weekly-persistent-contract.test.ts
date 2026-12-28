import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const sql = readFileSync(new URL('../../supabase/migrations/20261228000300_weekly_delivery_p1.sql', import.meta.url), 'utf-8')
const rpc = [
  'weekly_runner_context(text)', 'weekly_issue_register(uuid,jsonb)', 'weekly_candidates(uuid,uuid,integer)',
  'weekly_delivery_enqueue(uuid,uuid,uuid,uuid,text,text,text,timestamptz,text)', 'weekly_delivery_claim(uuid,uuid,integer)',
  'weekly_delivery_authorize(uuid,uuid,uuid)', 'weekly_delivery_complete(uuid,uuid,uuid,text,text,integer)',
  'weekly_unsubscribe_check(text)', 'weekly_unsubscribe_post(text)', 'weekly_delivery_webhook(text,uuid,text,text,timestamptz)',
]

describe('weekly persistent migration deployment boundaries (static source evidence only)', () => {
  it('does not schedule or activate a live transport when migrations are applied', () => {
    expect(sql).toContain('live_enabled boolean not null default false')
    expect(sql).not.toMatch(/cron\.schedule\s*\(/i)
    expect(sql.replace(/^--.*$/gm, '')).not.toMatch(/https:\/\/api\.resend\.com|Bearer\s+|service_role_key/i)
    expect(sql).toContain("s.delivery_mode=p_mode")
    expect(sql).toContain('s.live_enabled and s.collection_enabled')
    expect(sql).toContain('weekly_private.in_dispatch_window(clock_timestamp())')
    expect(sql).toContain("timezone('America/Toronto',p_now)::time>=time '10:00'")
    expect(sql).toContain("timezone('America/Toronto',p_now)::time<time '10:00'")
    expect(sql).toContain('jsonb_build_object(\'ticket\',token)')
    expect(sql).toContain("now()+interval '90 seconds'")
    expect(sql).toContain('t.consumed_at is not null')
    expect(sql).toContain("now()+interval '5 minutes'")
  })
  it('all callable P1 operations are service-only RPCs; tables stay private', () => {
    for (const sig of rpc) {
      expect(sql).toContain('revoke all on function public.' + sig + ' from public,anon,authenticated,service_role;')
      expect(sql).toContain('grant execute on function public.' + sig + ' to service_role;')
      expect(sql).not.toContain('grant execute on function public.' + sig + ' to authenticated;')
    }
    expect(sql).toContain('revoke all on all tables in schema weekly_private from public,anon,authenticated,service_role')
    expect(sql).toContain('alter table weekly_private.allowlist enable row level security')
    expect(sql).toContain('alter table weekly_private.approved_releases enable row level security')
    expect(sql).toContain('revoke all on function weekly_private.trigger_runner() from public,anon,authenticated,service_role')
  })
  it('rejects unapproved/replaced snapshots and binds every claim and body to exact issue', () => {
    expect(sql).toContain('unique(target,week_start)')
    expect(sql).toContain('Approved weekly release is immutable; may only revoke once')
    expect(sql).toContain('p_release is distinct from weekly_private.approved_context(r)')
    expect(sql).toContain('p_release.week_start=weekly_private.target_week()')
    expect(sql).toContain('artifact_url=site_origin')
    expect(sql).toContain('s.consent_at<=i.created_at')
    expect(sql).toContain('p_locale is distinct from s.locale then return null')
    expect(sql).toContain("encode(sha256(convert_to(p_payload_text,'UTF8')),'hex')<>p_payload_sha256")
    expect(sql).toContain("payload->'to' is distinct from jsonb_build_array(u.email)")
    expect(sql).toContain('for update skip locked')
    expect(sql).toContain('d.lease_run_id is distinct from p_run_id')
    expect(sql).toContain('or d.authorized_at is not null')
    expect(sql).toContain("first_attempt_at+interval '23 hours 55 minutes'")
    expect(sql).toContain('update weekly_private.issue_budget set attempts=attempts+1')
    expect(sql).toContain('update weekly_private.day_budget set attempts=attempts+1')
  })
  it('keeps unsubscribe separate from confirmation, and events cannot regress suppression', () => {
    const check = sql.slice(sql.indexOf('create function public.weekly_unsubscribe_check'),sql.indexOf('create function public.weekly_unsubscribe_post'))
    expect(check).not.toMatch(/update\s+weekly_private/i)
    const post = sql.slice(sql.indexOf('create function public.weekly_unsubscribe_post'),sql.indexOf('create function public.weekly_delivery_webhook'))
    expect(post).toContain("set enabled=false")
    expect(post).toContain("case when authorized_at is not null or outcome_unknown then 'unknown' else 'skipped' end")
    expect(post).toContain("token.verified_address_digest is distinct from sha256(convert_to(address,'UTF8'))")
    expect(sql).toContain("when status='suppressed' then status")
    expect(sql).toContain('d.provider_id is not null and d.provider_id<>p_provider_id')
    expect(sql).toContain('weekly_private.suppressions')
  })
  it('purges only inactive terminal private body, retaining the hash and ledger', () => {
    const purge = sql.slice(sql.indexOf('create function weekly_private.purge_terminal_payloads'),sql.indexOf('-- Explicit service-only RPC grants.'))
    expect(purge).toContain('set payload_text=null,payload_purged_at=now()')
    expect(purge).toContain("status in ('accepted','delivered','skipped','suppressed','unknown','failed')")
    expect(purge).toContain("<=now()-interval '24 hours'")
    expect(purge).not.toMatch(/payload_sha256=null|delete from|cron\.schedule/i)
    expect(purge).toContain('revoke all on function weekly_private.purge_terminal_payloads() from public,anon,authenticated,service_role')
  })

})
