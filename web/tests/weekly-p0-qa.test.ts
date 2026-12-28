import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
vi.mock('../src/lib/supabase', () => ({getSupabase: vi.fn()}))
import type { UtscBundle } from '../src/data/types'
import { completedWeeklyIssue, weeklyIssue, weeklyDocument } from '../src/features/email/weeklyIssue'
import { renderWeeklyHtml, renderWeeklyText } from '../src/features/email/weeklyTemplate'
import { defaults } from '../src/features/email/preferences'

const source = () => JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8')) as UtscBundle
function fixture(): UtscBundle {
  const b = source()
  b.manifest = { ...b.manifest, posting_from: '2025-01-01', posting_to: '2027-12-31', run_status: 'complete' }
  const first = { ...b.market_jobs[0], source: 'verified-qa' }
  b.market_jobs = [
    { ...first, job_key: 'qa-prev', posted_date: '2026-10-18', posted_precision: 'date' },
    { ...first, job_key: 'qa-first', posted_date: '2026-10-19', posted_precision: 'date' },
    { ...first, job_key: 'qa-end', posted_date: '2026-10-25', posted_precision: 'date', career_level: 'new_grad' },
    { ...first, job_key: 'qa-next', posted_date: '2026-10-26', posted_precision: 'date' },
    { ...first, job_key: 'qa-unknown', posted_date: '2026-10-20', posted_precision: 'unknown' },
    { ...first, job_key: 'qa-unreviewed', posted_date: '2026-10-20', posted_precision: 'date', role_classification_status: 'needs_review' },
  ]
  return b
}
describe('Independent weekly P0 content gate', () => {
  it.each([
    ['2026-10-26T03:59:59Z','2026-10-12','2026-10-18'],
    ['2026-10-26T04:00:00Z','2026-10-19','2026-10-25'],
    ['2026-03-09T03:59:59Z','2026-02-23','2026-03-01'],
    ['2026-03-09T04:00:00Z','2026-03-02','2026-03-08'],
    ['2026-11-02T04:59:59Z','2026-10-19','2026-10-25'],
    ['2026-11-02T05:00:00Z','2026-10-26','2026-11-01'],
  ])('computes Toronto preceding complete calendar week at %s', (now, from, to) => {
    expect(completedWeeklyIssue(fixture(), false, new Date(now))).toMatchObject({ from, to, covered: true })
  })
  it('counts only in-week, originally dated formal postings including Sunday', () => {
    const issue = completedWeeklyIssue(fixture(), false, new Date('2026-10-26T16:00:00Z'))
    expect(issue).toMatchObject({ from: '2026-10-19', to: '2026-10-25', posted: 2, internships: 1, covered: true })
    expect(issue?.marketPath).toBe('/market?from=2026-10-19&to=2026-10-25')
  })
  it('does not silently send an old period when snapshot does not cover the selected complete week', () => {
    const b = fixture()
    b.manifest.posting_to = '2026-10-18'
    expect(completedWeeklyIssue(b, false, new Date('2026-10-26T16:00:00Z'))).toBeNull()
    // Existing guest preview still supports showing its latest covered week.
    expect(weeklyIssue(b, false, new Date('2026-10-26T16:00:00Z'))).toMatchObject({ from: '2026-10-12', to: '2026-10-18' })
  })
  it.each(['partial', 'failed'] as const)('rejects %s data for delivery', status => {
    const b = fixture()
    b.manifest.run_status = status
    expect(completedWeeklyIssue(b, false, new Date('2026-10-26T16:00:00Z'))).toBeNull()
  })
  it('rejects synthetic, missing dates and incomplete range while preserving observed zero', () => {
    const now = new Date('2026-10-26T16:00:00Z')
    const b = fixture()
    expect(completedWeeklyIssue(b, true, now)).toBeNull()
    b.market_jobs = []
    expect(completedWeeklyIssue(b, false, now)).toMatchObject({ posted: 0, internships: 0, covered: true })
    b.manifest.posting_from = null
    expect(completedWeeklyIssue(b, false, now)).toBeNull()
    b.manifest.posting_from = '2026-10-20'
    expect(completedWeeklyIssue(b, false, now)).toBeNull()
    b.manifest.posting_from = '2026-10-19'
    b.manifest.posting_to = null
    expect(completedWeeklyIssue(b, false, now)).toBeNull()
    b.manifest.posting_from = '2026-10-19'
    for(const invalid of ['zzzz','2026-13-99','2026-02-31']) {
      b.manifest.posting_to = invalid
      expect(completedWeeklyIssue(b,false,now)).toBeNull()
    }
  })
  it.each(['zh','en','fr'] as const)('keeps the original preview in %s and defaults disabled', lang => {
    expect(defaults.enabled).toBe(false)
    const issue = weeklyIssue(source(), true)!
    const doc = weeklyDocument(issue, lang, 'http://127.0.0.1:5310/?secret=should-not-propagate#/weekly', true)
    const html = renderWeeklyHtml(doc)
    const plain = renderWeeklyText(doc)
    for (const rendered of [html, plain]) {
      expect(rendered).toContain(doc.period)
      expect(rendered).not.toContain('should-not-propagate')
    }
    expect(doc.notices).toHaveLength(3)
    expect(html).toContain('default-src &#39;none&#39;'.replaceAll('&#39;', "'"))
  })
})

describe('Independent real-mode rendering security', () => {
  const site = 'https://example.invalid'
  const unsubscribe = 'https://unsubscribe.example.invalid'
  const mode = {
    mode: 'send' as const, approvedSiteOrigin: site, approvedUnsubscribeOrigin: unsubscribe,
    unsubscribeUrl: unsubscribe + '/weekly/remove?token=opaque-qa',
    senderIdentity: 'QA <UTSC>', contactAddress: 'QA & Contact'
  }
  const issue = () => completedWeeklyIssue(fixture(), false, new Date('2026-10-26T16:00:00Z'))!
  it.each(['en','zh','fr'] as const)('renders explicit send only into approved links in %s', lang => {
    const doc = weeklyDocument(issue(), lang, site + '/?leak=no#/weekly', false, mode)
    expect(doc.links.some(link => link.href === mode.unsubscribeUrl)).toBe(true)
    const html = renderWeeklyHtml(doc)
    const text = renderWeeklyText(doc)
    expect(html).toContain('QA &lt;UTSC&gt;')
    expect(html).toContain('QA &amp; Contact')
    expect(text).toContain(mode.senderIdentity)
    expect(text).toContain(mode.unsubscribeUrl)
    expect(html).not.toContain('leak=no')
    expect(text).not.toContain('leak=no')
    expect(doc.links.every(link => [site, unsubscribe].includes(new URL(link.href).origin))).toBe(true)
  })
  it('rejects preview, opted-out, mismatched site and untrusted unsubscribe destinations', () => {
    expect(() => weeklyDocument(weeklyIssue(fixture(), true)!, 'en', site, false, mode)).toThrow()
    expect(() => weeklyDocument(issue(), 'en', site, true, mode)).toThrow()
    expect(() => weeklyDocument(issue(), 'en', 'https://evil.invalid', false, mode)).toThrow()
    for (const url of ['http://unsubscribe.example.invalid/remove', 'https://unsubscribe.example.invalid.evil.invalid/remove', 'https://user:password@unsubscribe.example.invalid/remove','https://unsubscribe.example.invalid/remove#token']) {
      expect(() => weeklyDocument(issue(), 'en', site, false, { ...mode, unsubscribeUrl: url })).toThrow()
    }
  })
})

describe('Independent SQL source-only guard (no migration execution)', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/20261228000200_weekly_subscription_p0.sql', import.meta.url), 'utf8')
  it('starts closed and cannot enable real delivery via this migration', () => {
    expect(sql).toMatch(/collection_enabled boolean not null default false/i)
    expect(sql).toMatch(/delivery_mode text not null default 'off' check \(delivery_mode in \('off', 'dry_run'\)\)/i)
    expect(sql).not.toMatch(/\bcron\.schedule\(|\bnet\.http_post\(/i)
  })
  it('keeps sensitive tables inaccessible and checks caller scope', () => {
    for (const table of ['settings', 'subscriptions', 'consent_events', 'issues', 'deliveries', 'unsubscribe_tokens', 'delivery_events']) {
      expect(sql).toContain('alter table weekly_private.' + table + ' enable row level security')
    }
    expect(sql).toContain('revoke all on all tables in schema weekly_private from public, anon, authenticated, service_role')
    expect(sql).not.toMatch(/grant\s+[^;]*on\s+(all tables in schema\s+weekly_private|table\s+weekly_private)/i)
    expect(sql).toContain('caller uuid := auth.uid()')
    expect(sql).toContain('where user_id = caller')
    expect(sql).toContain('on delete cascade')
    expect(sql).toContain('grant execute on function public.weekly_subscription_read() to authenticated')
  })
})

describe('Independent subscription adapter fail-closed parsing', () => {
  it('rejects malformed RPC data (not a fallback to browser consent)', async () => {
    const { decodeSubscription, subscriptionConsentVersion } = await import('../src/features/email/subscriptionApi')
    expect(subscriptionConsentVersion).toBe('weekly-v1')
    for (const bad of [
      false, null, [], {enabled: true, language: 'en', consent_version: 'weekly-v1'},
      {enabled: 'true', language: 'en', consent_version: 'weekly-v1', collection_enabled: true},
      {enabled: true, language: 'site', consent_version: 'weekly-v1', collection_enabled: true},
      {enabled: true, language: 'en', consent_version: 'old', collection_enabled: true},
      {enabled: true, language: 'fr', consent_version: null, collection_enabled: true},
    ]) expect(decodeSubscription(bad)).toBeNull()
    expect(decodeSubscription({enabled:true, language:'zh', consent_version:'weekly-v1', collection_enabled:false})).not.toBeNull()
    expect(decodeSubscription({enabled:false, language:'fr', consent_version:null, collection_enabled:false})).not.toBeNull()
  })
})

describe('Real public staging regression when supplied a release-matched local snapshot', () => {
  const path = process.env.UTSC_P0_PUBLIC_QA_BUNDLE
  it.runIf(!!path)('blocks the actual approved 2026-12-28 snapshot for the incomplete last week', () => {
    const bytes = readFileSync(path!)
    expect(createHash('sha256').update(bytes).digest('hex')).toBe('2ec620f1b5512431cdc69b55b717e367e01750b97c2e4c9b2579d88c76e2fe76')
    const b = JSON.parse(bytes.toString('utf8')) as UtscBundle
    expect(b.manifest).toMatchObject({ dataset_version: '2.0.20261228041415', run_status: 'complete', posting_to: '2026-12-21' })
    const now = new Date('2026-12-28T16:00:00Z')
    expect(completedWeeklyIssue(b, false, now)).toBeNull()
    const control = { ...b, manifest: { ...b.manifest, posting_to: '2026-12-27' } }
    expect(completedWeeklyIssue(control, false, now)).toMatchObject({ from:'2026-12-21', to:'2026-12-27', covered:true, posted:1, internships:1 })
    expect(completedWeeklyIssue({...control, market_jobs:[]}, false, now)).toMatchObject({posted:0, internships:0})
  })
})

describe('Independent local delivery invariants (no provider or DB)', () => {
  const target = 'staging' as const
  async function fixtureIssue(asTarget: 'staging'|'production' = target, variation = '') {
    const b = fixture()
    const week = completedWeeklyIssue(b, false, new Date('2026-10-26T16:00:00Z'))!
    const bytes = new TextEncoder().encode(JSON.stringify({...b, qa:variation}))
    const receipt = {target:asTarget, datasetVersion:b.manifest.dataset_version,
      bundleSha256:createHash('sha256').update(bytes).digest('hex'), inventorySha256:'a'.repeat(64),codeCommit:'b'.repeat(40)}
    const { reviewIssue } = await import('../../supabase/functions/_shared/weekly-delivery')
    const r = await reviewIssue(receipt, receipt, bytes, week as Parameters<typeof reviewIssue>[3], new Date(Time()))
    expect(r).not.toBeNull()
    return {r:r!, receipt, bytes, week, reviewIssue}
  }
  it('rejects mismatching release receipts, corrupted bytes and false completion', async () => {
    const {reviewIssue, receipt, bytes, week} = await fixtureIssue()
    expect(await reviewIssue(receipt, {...receipt,target:'production'}, bytes, week as Parameters<typeof reviewIssue>[3], new Date(Time()))).toBeNull()
    expect(await reviewIssue(receipt, {...receipt,inventorySha256:'c'.repeat(64)}, bytes, week as Parameters<typeof reviewIssue>[3], new Date(Time()))).toBeNull()
    expect(await reviewIssue(receipt, receipt, bytes, week as Parameters<typeof reviewIssue>[3], new Date(Time()+7*86_400_000))).toBeNull()
    const corrupt = new Uint8Array(bytes); corrupt[0] ^= 1
    expect(await reviewIssue(receipt, receipt, corrupt, week as Parameters<typeof reviewIssue>[3], new Date(Time()))).toBeNull()
    const b = fixture(); b.manifest.posting_to = '2026-10-24'
    const partial = new TextEncoder().encode(JSON.stringify(b))
    const forged = {...receipt,bundleSha256:createHash('sha256').update(partial).digest('hex')}
    expect(await reviewIssue(forged,forged,partial,week as Parameters<typeof reviewIssue>[3], new Date(Time()))).toBeNull()
    b.manifest.posting_to = 'zzzz'
    const malformed = new TextEncoder().encode(JSON.stringify(b))
    const badPin = {...receipt,bundleSha256:createHash('sha256').update(malformed).digest('hex')}
    expect(await reviewIssue(badPin,badPin,malformed,week as Parameters<typeof reviewIssue>[3],new Date(Time()))).toBeNull()
  })
  it('cannot activate a real transport even with an invalid mode or valid receipt', async () => {
    const {createWeeklyDeliveryReview} = await import('../../supabase/functions/_shared/weekly-delivery')
    const {r} = await fixtureIssue()
    const mock = createWeeklyDeliveryReview()
    mock.fixture('fixture-a','fixture-address-a',true,'zh')
    mock.consent('fixture-a',true)
    expect(mock.attempt('fixture-a',r,Time())).toBe('off')
    expect(mock.inspect('fixture-a',r)).toBeNull()
    expect(() => mock.setMode('real' as never)).toThrow()
    mock.setMode('dry_run')
    expect(mock.attempt('fixture-a',r,Time())).toBe('dry-run')
    expect(mock.inspect('fixture-a',r)).toBeNull()
  })
  it('simultaneous and changed-snapshot retries are one issue, and language changes cannot reopen it', async () => {
    const {createWeeklyDeliveryReview} = await import('../../supabase/functions/_shared/weekly-delivery')
    const {r} = await fixtureIssue()
    const second = (await fixtureIssue(target,'new pin')).r
    const mock = createWeeklyDeliveryReview('mock')
    mock.fixture('fixture-a','fixture-address-a',true,'zh'); mock.consent('fixture-a',true)
    const results = await Promise.all([1,2,3].map(() => Promise.resolve().then(() => mock.attempt('fixture-a',r,Time()))))
    expect(results.sort()).toEqual(['accepted','duplicate','duplicate'])
    mock.setLocale('fixture-a','fr')
    expect(mock.attempt('fixture-a',second,Time())).toBe('duplicate')
    expect(mock.inspect('fixture-a',r)).toMatchObject({attempts:1,locale:'zh',status:'accepted'})
  })
  it('scanner GET does not unsubscribe; POST cancels waiting attempt and stale-address token cannot revoke new address', async () => {
    const {createWeeklyDeliveryReview} = await import('../../supabase/functions/_shared/weekly-delivery')
    const {r} = await fixtureIssue()
    const mock = createWeeklyDeliveryReview('mock')
    mock.fixture('fixture-a','fixture-address-a',true,'en')
    mock.fixture('fixture-b','fixture-address-b',false,'en')
    expect(mock.consent('fixture-b',true)).toBe(false)
    mock.consent('fixture-a',true)
    expect(mock.mockToken('fixture-token-a','fixture-a',Time()+86_400_000)).toBe(true)
    expect(mock.unsubscribe('fixture-token-a',Time(),'GET')).toBe('confirm')
    expect(mock.attempt('fixture-a',r,Time(),'transient')).toBe('retry')
    expect(mock.unsubscribe('fixture-token-a',Time()+1,'POST')).toBe('opted-out')
    expect(mock.attempt('fixture-a',r,Time()+60_000)).toBe('not-eligible')
    mock.fixture('fixture-a','fixture-address-c',true,'en')
    mock.consent('fixture-a',true)
    expect(mock.unsubscribe('fixture-token-a',Time()+2,'POST')).toBe('invalid')
    expect(mock.attempt('fixture-a',r,Time()+60_000)).toBe('duplicate')
    expect(mock.inspect('fixture-a',r)).toMatchObject({status:'skipped',attempts:1})
  })
  it('rejects cross-environment issues and malformed events, then preserves terminal suppression on late delivery', async () => {
    const {createWeeklyDeliveryReview} = await import('../../supabase/functions/_shared/weekly-delivery')
    const {r} = await fixtureIssue()
    const prod = (await fixtureIssue('production')).r
    const mock = createWeeklyDeliveryReview('mock','staging')
    mock.fixture('fixture-a','fixture-address-a',true,'en'); mock.consent('fixture-a',true)
    expect(mock.attempt('fixture-a',prod,Time())).toBe('not-eligible')
    expect(mock.attempt('fixture-a',r,Time(),'invalid' as never)).toBe('not-eligible')
    expect(mock.attempt('fixture-a',r,Time())).toBe('accepted')
    expect(mock.mockEvent('fixture-event-1','fixture-a',r,'invalid' as never)).toBe(false)
    expect(mock.mockEvent('fixture-event-1','fixture-a',r,'complained')).toBe(true)
    expect(mock.mockEvent('fixture-event-1','fixture-a',r,'complained')).toBe(false)
    expect(mock.mockEvent('fixture-event-2','fixture-a',r,'delivered')).toBe(true)
    expect(mock.inspect('fixture-a',r)).toMatchObject({status:'suppressed'})
  })
  it('enforces fixture-only budget including retries, not skipped preview requests', async () => {
    const {createWeeklyDeliveryReview} = await import('../../supabase/functions/_shared/weekly-delivery')
    const {r} = await fixtureIssue()
    const mock = createWeeklyDeliveryReview('dry_run','staging',2)
    for(const id of ['fixture-a','fixture-b']) {mock.fixture(id,'fixture-address-'+id,true,'en');mock.consent(id,true)}
    expect(mock.attempt('fixture-a',r,Time())).toBe('dry-run')
    mock.setMode('mock')
    expect(mock.attempt('fixture-a',r,Time(),'transient')).toBe('retry')
    expect(mock.attempt('fixture-a',r,Time())).toBe('not-due')
    expect(mock.attempt('fixture-a',r,Time()+60_000)).toBe('accepted')
    expect(mock.attempt('fixture-b',r,Time()+60_000)).toBe('budget-exhausted')
    expect(mock.inspect('fixture-b',r)).toBeNull()
  })
  it('freezes the first approved snapshot for the entire issue, including deferred recipients and retries', async () => {
    const {createWeeklyDeliveryReview} = await import('../../supabase/functions/_shared/weekly-delivery')
    const {r} = await fixtureIssue()
    const replacement = (await fixtureIssue(target,'replacement snapshot')).r
    const mock = createWeeklyDeliveryReview('mock')
    for(const id of ['fixture-a','fixture-b']) {mock.fixture(id,'fixture-address-'+id,true,'en');mock.consent(id,true)}
    expect(mock.attempt('fixture-a',r,Time(),'ambiguous')).toBe('retry')
    expect(['not-eligible','pin-mismatch']).toContain(mock.attempt('fixture-a',replacement,Time()+60_000))
    const frozen=mock.inspect('fixture-a',r)!
    expect(frozen).toMatchObject({attempts:1,status:'retry',locale:'en',addressVersion:'fixture-address-fixture-a'})
    expect(frozen.deliveryId).toMatch(/^[0-9a-f-]{36}$/)
    expect(frozen.idempotencyKey).toBe('weekly-'+frozen.deliveryId)
    mock.setLocale('fixture-a','fr')
    expect(['not-eligible','pin-mismatch']).toContain(mock.attempt('fixture-b',replacement,Time()+60_000))
    expect(mock.inspect('fixture-b',r)).toBeNull()
    expect(mock.attempt('fixture-a',r,Time()+60_000)).toBe('accepted')
    expect(mock.inspect('fixture-a',r)).toMatchObject({deliveryId:frozen.deliveryId,idempotencyKey:frozen.idempotencyKey,fixturePayloadIdentity:frozen.fixturePayloadIdentity,locale:'en',attempts:2})
    expect(mock.attempt('fixture-b',r,Time()+60_000)).toBe('accepted')
    expect(mock.inspect('fixture-b',r)?.deliveryId).not.toBe(frozen.deliveryId)
  })
  it('quarantines ambiguous acceptance outside provider window', async () => {
    const {createWeeklyDeliveryReview} = await import('../../supabase/functions/_shared/weekly-delivery')
    const {r} = await fixtureIssue()
    const mock = createWeeklyDeliveryReview('mock')
    mock.fixture('fixture-a','fixture-address-a',true,'en'); mock.consent('fixture-a',true)
    expect(mock.attempt('fixture-a',r,Time(),'ambiguous')).toBe('retry')
    expect(mock.attempt('fixture-a',r,Time()+86_400_000)).toBe('unknown')
    expect(mock.attempt('fixture-a',r,Time()+86_400_001)).toBe('duplicate')
    expect(mock.inspect('fixture-a',r)).toMatchObject({attempts:1,status:'unknown'})
  })
})
function Time() { return Date.parse('2026-10-26T16:00:00Z') }

describe('Independent RPC transport fencing (mock, no network)', () => {
  it('refuses wrong-session, revoked, and unverified opt-in requests; pins the matching account token', async () => {
    const {getSupabase} = await import('../src/lib/supabase')
    const {subscriptionRequest} = await import('../src/features/email/subscriptionApi')
    const state = {user:{id:'fixture-a',email_confirmed_at:'2026-10-23',email:'fixture@example.invalid'},access_token:'fixture-only-token'}
    const rpc = vi.fn()
    const setHeader = vi.fn()
    const abortSignal = vi.fn().mockResolvedValue({error:null,data:{enabled:false,language:'en',consent_version:null,collection_enabled:false}})
    setHeader.mockReturnValue({abortSignal})
    rpc.mockReturnValue({setHeader})
    const getSession = vi.fn().mockResolvedValue({data:{session:state}})
    vi.mocked(getSupabase).mockReturnValue({auth:{getSession},rpc} as unknown as ReturnType<typeof getSupabase>)
    const ac = new AbortController()
    expect(await subscriptionRequest('fixture-b',ac.signal,{enabled:true},'en')).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
    expect(await subscriptionRequest('fixture-a',ac.signal,{enabled:true},'en','old@example.invalid')).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
    state.user.email_confirmed_at = ''
    expect(await subscriptionRequest('fixture-a',ac.signal,{enabled:true},'en')).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
    ac.abort()
    expect(await subscriptionRequest('fixture-a',ac.signal)).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
    const active = new AbortController()
    expect(await subscriptionRequest('fixture-a',active.signal,{enabled:false},'en','fixture@example.invalid')).not.toBeNull()
    expect(rpc).toHaveBeenCalledExactlyOnceWith('weekly_subscription_set_enabled',{p_enabled:false,p_locale:'en',p_consent_version:'weekly-v1'})
    expect(setHeader).toHaveBeenCalledExactlyOnceWith('Authorization','Bearer fixture-only-token')
    expect(abortSignal).toHaveBeenCalledExactlyOnceWith(active.signal)
    vi.mocked(getSupabase).mockReset()
  })
})

describe('Integrated offline content-to-provider contract', () => {
  it.each(['en','zh','fr'] as const)('builds a single immutable fixture with %s send body and RFC8058 headers, no networking', async lang => {
    const {buildResendFixtureRequest,runResendFixtureRequest} = await import('../../supabase/functions/_shared/weekly-resend-contract')
    const url = 'https://example.invalid/weekly/unsubscribe/fixture-abcdef123'
    const issue = completedWeeklyIssue(fixture(),false,new Date(Time()))!
    const doc = weeklyDocument(issue,lang,'https://example.invalid',false,{mode:'send',approvedSiteOrigin:'https://example.invalid',
      approvedUnsubscribeOrigin:'https://example.invalid',unsubscribeUrl:url,senderIdentity:'QA',contactAddress:'Test address'})
    const message={from:'weekly@example.invalid',to:'recipient@example.invalid',deliveryId:'123e4567-e89b-42d3-a456-426614174000',
      subject:doc.title,html:renderWeeklyHtml(doc),text:renderWeeklyText(doc),unsubscribeUrl:url}
    const request=buildResendFixtureRequest(message)
    expect(request.url).toBe('https://api.resend.com/emails')
    expect(JSON.parse(request.body)).toMatchObject({to:['recipient@example.invalid'],headers:{'List-Unsubscribe':'<'+url+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}})
    const transport={kind:'fixture-test-double' as const,request:vi.fn().mockResolvedValue({status:200,json:()=>({id:'fixture-id'})})}
    expect(await runResendFixtureRequest(message,transport,Time())).toEqual({kind:'accepted',providerId:'fixture-id'})
    expect(transport.request).toHaveBeenCalledExactlyOnceWith(request)
    transport.request.mockReset()
    await expect(runResendFixtureRequest({...message,to:'should-never-send@external.invalid'},transport,Time())).rejects.toThrow()
    await expect(runResendFixtureRequest({...message,text:'omitted'},transport,Time())).rejects.toThrow()
    expect(transport.request).not.toHaveBeenCalled()
    transport.request.mockResolvedValue({status:503,json:()=>({})})
    expect(await runResendFixtureRequest(message,transport,Time())).toEqual({kind:'ambiguous'})
  })
})
