import { describe, expect, it } from 'vitest'
import { createWeeklyDeliveryReview, reviewIssue, type ApprovedReceipt, type CompletedWeek } from '../../supabase/functions/_shared/weekly-delivery'
import { readFileSync } from 'node:fs'

const bytes = new TextEncoder().encode(JSON.stringify({ manifest: { dataset_version: 'fixture-v1', run_status: 'complete',
  posting_from: '2026-12-21', posting_to: '2026-12-27' } }))
const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
  .map(byte => byte.toString(16).padStart(2, '0')).join('')
const receipt: ApprovedReceipt = { target: 'staging', datasetVersion: 'fixture-v1', bundleSha256: sha,
  inventorySha256: 'a'.repeat(64), codeCommit: 'b'.repeat(40) }
const week: CompletedWeek = { from: '2026-12-21', to: '2026-12-27', completed: true, synthetic: false,
  covered: true, dataset_version: 'fixture-v1' }
const now = new Date('2026-12-28T15:00:00Z')
const issue = (await reviewIssue(receipt, receipt, bytes, week, now))!
const ready = () => {
  const app = createWeeklyDeliveryReview('mock')
  app.fixture('fixture-a', 'fixture-address-a', true, 'zh')
  app.consent('fixture-a', true)
  return app
}

describe('P0 review gates and simulated lifecycle', () => {
  it('binds complete approved snapshot bytes, target, version and full ISO week', async () => {
    expect(issue.weekStart).toBe('2026-12-21')
    expect(await reviewIssue(receipt, { ...receipt, target: 'production' }, bytes, week, now)).toBeNull()
    expect(await reviewIssue(receipt, { ...receipt, inventorySha256: 'd'.repeat(64) }, bytes, week, now)).toBeNull()
    expect(await reviewIssue(receipt, receipt, new TextEncoder().encode('{}'), week, now)).toBeNull()
    expect(await reviewIssue(receipt, receipt, bytes, { ...week, to: '2026-12-26' }, now)).toBeNull()
    expect(await reviewIssue(receipt, receipt, bytes, { ...week, from: '2026-12-20' }, now)).toBeNull()
    expect(await reviewIssue(receipt, receipt, bytes, { ...week, dataset_version: 'fixture-other' }, now)).toBeNull()
  })
  it('rejects a valid past week and approved but partial snapshot instead of falling back', async () => {
    expect(await reviewIssue(receipt, receipt, bytes, week, new Date('2027-01-04T15:00:00Z'))).toBeNull()
    expect(await reviewIssue(receipt, receipt, bytes, week, new Date('2026-12-28T04:59:59Z'))).toBeNull()
    const partial = new TextEncoder().encode(JSON.stringify({ manifest: { dataset_version: 'fixture-v1',
      run_status: 'complete', posting_from: '2026-12-21', posting_to: '2026-12-21' } }))
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', partial))]
      .map(byte => byte.toString(16).padStart(2, '0')).join('')
    const pin = { ...receipt, bundleSha256: digest }
    expect(await reviewIssue(pin, pin, partial, week, now)).toBeNull()
  })
  it('default off and dry-run never create provider outcomes or ledger entries', () => {
    const app = createWeeklyDeliveryReview()
    app.fixture('fixture-a', 'fixture-address-a', true)
    app.consent('fixture-a', true)
    expect(app.attempt('fixture-a', issue, 0)).toBe('off')
    app.setMode('dry_run')
    expect(app.attempt('fixture-a', issue, 0)).toBe('dry-run')
    expect(app.inspect('fixture-a', issue)).toBeNull()
  })
  it('requires verified email and explicit consent, never locale change alone', () => {
    const app = createWeeklyDeliveryReview('mock')
    app.fixture('fixture-a', 'fixture-address-a', false)
    expect(app.consent('fixture-a', true)).toBe(false)
    app.fixture('fixture-a', 'fixture-address-a', true)
    app.setLocale('fixture-a', 'fr')
    expect(app.attempt('fixture-a', issue, 0)).toBe('not-eligible')
    app.consent('fixture-a', true)
    expect(app.attempt('fixture-a', issue, 0)).toBe('accepted')
    app.setLocale('fixture-a', 'en')
    expect(app.attempt('fixture-a', issue, 0)).toBe('duplicate')
    expect(app.inspect('fixture-a', issue)?.locale).toBe('fr')
  })
  it('keeps issue identity when language or approved source version is updated', async () => {
    const app = ready()
    expect(app.attempt('fixture-a', issue, 0)).toBe('accepted')
    app.setLocale('fixture-a', 'fr')
    expect(app.attempt('fixture-a', issue, 1000)).toBe('duplicate')
    const newIssue = (await reviewIssue({ ...receipt, codeCommit: 'c'.repeat(40) },
      { ...receipt, codeCommit: 'c'.repeat(40) }, bytes, week, now))!
    expect(app.attempt('fixture-a', newIssue, 1000)).toBe('duplicate')
  })
  it('rechecks opt-out on retries; GET is scanner-safe and POST opts out', () => {
    const app = ready()
    expect(app.attempt('fixture-a', issue, 0, 'ambiguous')).toBe('retry')
    app.mockToken('fixture-token', 'fixture-a', 100_000)
    expect(app.unsubscribe('fixture-token', 1, 'GET')).toBe('confirm')
    expect(app.attempt('fixture-a', issue, 10)).toBe('not-due')
    expect(app.unsubscribe('fixture-token', 10, 'POST')).toBe('opted-out')
    expect(app.attempt('fixture-a', issue, 60_000)).toBe('not-eligible')
  })
  it('does not retry an unconfirmed acceptance outside the idempotency window', () => {
    const app = ready()
    expect(app.attempt('fixture-a', issue, 0, 'ambiguous')).toBe('retry')
    expect(app.attempt('fixture-a', issue, 24 * 60 * 60 * 1000)).toBe('unknown')
    expect(app.attempt('fixture-a', issue, 24 * 60 * 60 * 1000 + 1)).toBe('duplicate')
  })
  it('address change requires fresh consent and does not reuse old payload or token', () => {
    const app = ready()
    app.mockToken('fixture-token', 'fixture-a', 1_000_000)
    expect(app.attempt('fixture-a', issue, 0, 'transient')).toBe('retry')
    app.fixture('fixture-a', 'fixture-address-b', true)
    expect(app.attempt('fixture-a', issue, 60_000)).toBe('not-eligible')
    app.consent('fixture-a', true)
    expect(app.unsubscribe('fixture-token', 100, 'POST')).toBe('invalid')
    expect(app.attempt('fixture-a', issue, 60_000)).toBe('duplicate')
    expect(app.inspect('fixture-a', issue)?.status).toBe('skipped')
  })
  it('separates acceptance from delivery, deduplicates outcomes, never regresses suppression', () => {
    const app = ready()
    expect(app.attempt('fixture-a', issue, 0)).toBe('accepted')
    expect(app.mockEvent('fixture-delivered', 'fixture-a', issue, 'delivered')).toBe(true)
    expect(app.inspect('fixture-a', issue)?.status).toBe('delivered')
    expect(app.mockEvent('fixture-delivered', 'fixture-a', issue, 'complained')).toBe(false)
    expect(app.mockEvent('fixture-complaint', 'fixture-a', issue, 'complained')).toBe(true)
    expect(app.mockEvent('fixture-delayed', 'fixture-a', issue, 'delivered')).toBe(true)
    expect(app.inspect('fixture-a', issue)?.status).toBe('suppressed')
    expect(app.consent('fixture-a', true)).toBe(false)
  })
  it('keeps an ambiguous outcome unknown through a later definitive failure', () => {
    const app = ready()
    expect(app.attempt('fixture-a', issue, 0, 'ambiguous')).toBe('retry')
    expect(app.attempt('fixture-a', issue, 60_000, 'hard_failure')).toBe('unknown')
  })
  it('mock-only budget includes retries and refuses excess sends without creating a new delivery', () => {
    const app = createWeeklyDeliveryReview('dry_run', 'staging', 2)
    for (const id of ['fixture-a', 'fixture-b']) {
      app.fixture(id, 'fixture-address', true)
      app.consent(id, true)
    }
    expect(app.attempt('fixture-a', issue, 0)).toBe('dry-run')
    app.setMode('mock')
    expect(app.attempt('fixture-a', issue, 0, 'transient')).toBe('retry')
    expect(app.attempt('fixture-a', issue, 60_000)).toBe('accepted')
    expect(app.attempt('fixture-b', issue, 60_000)).toBe('budget-exhausted')
    expect(app.inspect('fixture-b', issue)).toBeNull()
  })
  it('opt-out cancels retry permanently for that week even after renewed consent', () => {
    const app = ready()
    expect(app.attempt('fixture-a', issue, 0, 'ambiguous')).toBe('retry')
    app.consent('fixture-a', false)
    expect(app.inspect('fixture-a', issue)?.status).toBe('unknown')
    expect(app.attempt('fixture-a', issue, 60_000)).toBe('not-eligible')
    app.consent('fixture-a', true)
    expect(app.attempt('fixture-a', issue, 60_000)).toBe('duplicate')
  })
  it('freezes first issued release for everyone and refuses same-week pin replacement after uncertainty', async () => {
    const app = ready()
    app.fixture('fixture-b', 'fixture-address-b', true, 'fr')
    app.consent('fixture-b', true)
    expect(app.attempt('fixture-a', issue, 0, 'ambiguous')).toBe('retry')
    const original = app.inspect('fixture-a', issue)!
    expect(original.idempotencyKey).toBe('weekly-' + original.deliveryId)
    app.setLocale('fixture-a', 'en')
    const replacement = { ...receipt, codeCommit: 'c'.repeat(40) }
    const changed = (await reviewIssue(replacement, replacement, bytes, week, now))!
    expect(app.attempt('fixture-a', changed, 60_000)).toBe('pin-mismatch')
    expect(app.attempt('fixture-b', changed, 60_000)).toBe('pin-mismatch')
    expect(app.inspect('fixture-a', issue)?.status).toBe('retry')
    expect(app.inspect('fixture-a', issue)?.attempts).toBe(1)
    expect(app.inspect('fixture-b', issue)).toBeNull()
    expect(app.mockEvent('fixture-wrong-pin', 'fixture-a', changed, 'delivered')).toBe(false)
    expect(app.attempt('fixture-a', issue, 60_000)).toBe('accepted')
    expect(app.inspect('fixture-a', issue)).toMatchObject({ deliveryId: original.deliveryId,
      idempotencyKey: original.idempotencyKey, fixturePayloadIdentity: original.fixturePayloadIdentity, locale: 'zh' })
    expect(app.attempt('fixture-a', changed, 60_001)).toBe('duplicate')
    expect(app.attempt('fixture-b', issue, 60_002)).toBe('accepted')
    expect(app.inspect('fixture-b', issue)?.fixturePayloadIdentity).not.toBe(original.fixturePayloadIdentity)
    expect(app.inspect('fixture-b', issue)?.idempotencyKey).not.toBe(original.idempotencyKey)
  })
  it('migration only proposes private, RLS-protected sources and authenticated RPC, no runtime scheduling', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/20261228000200_weekly_subscription_p0.sql', import.meta.url), 'utf8')
    expect(sql).toContain("default 'off'")
    expect(sql).toContain('collection_enabled boolean not null default false')
    expect(sql).toContain('unique (issue_id, user_id)')
    expect(sql).toContain('before update on weekly_private.issues')
    expect(sql).toContain("generated always as ('weekly-' || id::text) stored unique")
    expect(sql).toContain("auth.jwt() ->> 'email'")
    expect(sql).toContain('is distinct from current_email')
    expect(sql).toContain('alter table weekly_private.subscriptions enable row level security;')
    expect(sql).toContain('grant execute on function public.weekly_subscription_read() to authenticated;')
    expect(sql).not.toMatch(/cron\.schedule|net\.http|https?:\/\//i)
  })
})
