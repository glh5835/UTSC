/**
 * P0 LOCAL REVIEW ONLY. No HTTP endpoint, Deno serve, network transport,
 * secrets, database connection, real recipient addresses or cron.
 * This is the executable, deterministic model for later reviewed integration.
 */
export const CONSENT_VERSION = 'weekly-v1' as const
export type Locale = 'zh' | 'en' | 'fr'
export type ReviewMode = 'off' | 'dry_run' | 'mock'
type Target = 'staging' | 'production'
export interface ApprovedReceipt {
  target: Target
  datasetVersion: string
  bundleSha256: string
  inventorySha256: string
  codeCommit: string
}
function canonicalDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(v + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v
}
const sha256Pattern = /^[0-9a-f]{64}$/
const commitPattern = /^[0-9a-f]{40}$/
const dayMs = 86_400_000
const retryWindowMs = 24 * 60 * 60 * 1000
const maxAttempts = 5

export interface CompletedWeek {
  completed: true
  covered: true
  synthetic: false
  from: string
  to: string
  dataset_version: string
}

const verified = Symbol('verified-snapshot')
export interface ReviewedIssue {
  readonly [verified]: true
  readonly weekStart: string
  readonly weekEnd: string
  readonly release: Readonly<ApprovedReceipt>
}

/** Binds test fixture bytes to an independently expected approved receipt.
 * A later live entry point must obtain the expected receipt from an approved,
 * fixed-origin release configuration and run schema validation before computing
 * completedWeeklyIssue. This function intentionally does not make network calls.
 */
export async function reviewIssue(
  expected: ApprovedReceipt,
  actual: ApprovedReceipt,
  bytes: Uint8Array<ArrayBuffer>,
  week: CompletedWeek,
  now: Date,
): Promise<ReviewedIssue | null> {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) return null
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(part => [part.type, part.value]))
  const priorMonday = new Date(parts.year + '-' + parts.month + '-' + parts.day + 'T00:00:00Z')
  priorMonday.setUTCDate(priorMonday.getUTCDate() - (priorMonday.getUTCDay() + 6) % 7 - 7)
  const priorSunday = new Date(priorMonday.getTime() + 6 * dayMs)
  if (week.from !== priorMonday.toISOString().slice(0, 10)
    || week.to !== priorSunday.toISOString().slice(0, 10)) return null
  if ((expected.target !== 'staging' && expected.target !== 'production')
    || expected.target !== actual.target
    || !expected.datasetVersion
    || expected.datasetVersion !== actual.datasetVersion
    || expected.datasetVersion !== week.dataset_version
    || !sha256Pattern.test(expected.bundleSha256)
    || expected.bundleSha256 !== actual.bundleSha256
    || !sha256Pattern.test(expected.inventorySha256)
    || expected.inventorySha256 !== actual.inventorySha256
    || !commitPattern.test(expected.codeCommit)
    || expected.codeCommit !== actual.codeCommit
    || week.synthetic !== false || week.covered !== true || week.completed !== true
    || !/^\d{4}-\d{2}-\d{2}$/.test(week.from) || !/^\d{4}-\d{2}-\d{2}$/.test(week.to)) return null
  const start = new Date(week.from + 'T00:00:00Z')
  const end = new Date(week.to + 'T00:00:00Z')
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())
    || start.toISOString().slice(0, 10) !== week.from || end.toISOString().slice(0, 10) !== week.to
    || start.getUTCDay() !== 1 || end.getTime() - start.getTime() !== 6 * dayMs) return null
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('')
  if (digest !== expected.bundleSha256) return null
  let manifest: { dataset_version?: unknown; run_status?: unknown; posting_from?: unknown; posting_to?: unknown }
  try {
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (!parsed || typeof parsed.manifest !== 'object' || !parsed.manifest) return null
    manifest = parsed.manifest
  } catch { return null }
  if (manifest.dataset_version !== expected.datasetVersion || manifest.run_status !== 'complete'
    || !canonicalDate(manifest.posting_from) || !canonicalDate(manifest.posting_to)
    || manifest.posting_from > week.from || manifest.posting_to < week.to) return null
  return Object.freeze({ [verified]: true as const, weekStart: week.from, weekEnd: week.to, release: Object.freeze({ ...expected }) })
}

export type MockOutcome = 'accepted' | 'transient' | 'ambiguous' | 'hard_failure'
export type DeliveryStatus = 'retry' | 'accepted' | 'delivered' | 'skipped' | 'suppressed' | 'unknown' | 'failed'
export type AttemptResult = DeliveryStatus | 'off' | 'dry-run' | 'not-eligible' | 'duplicate' | 'not-due' | 'budget-exhausted' | 'pin-mismatch'
export type SimulatedEvent = 'delivered' | 'bounced' | 'complained' | 'suppressed'
interface Recipient {
  enabled: boolean
  verified: boolean
  locale: Locale
  addressVersion: string
  consentVersion: typeof CONSENT_VERSION | null
  consentAddressVersion: string | null
  suppressed: boolean
}
interface Delivery {
  deliveryId: string
  idempotencyKey: string
  fixturePayloadIdentity: string
  status: DeliveryStatus
  attempts: number
  firstAttempt: number
  nextRetry: number
  locale: Locale
  addressVersion: string
  ambiguous: boolean
}

function localeAllowed(locale: Locale) { return ['zh', 'en', 'fr'].includes(locale) }
function validId(value: string) {
  // Mock local identifiers only, not real email addresses.
  return /^fixture-[a-z0-9-]{1,64}$/.test(value)
}

/** In-memory worker state: controlled fixtures only. An attempt records a
 * simulated provider outcome synchronously; there is no callable transport.
 * This does NOT implement a persistent database claim/lease or webhook auth.
 */
export function createWeeklyDeliveryReview(mode: ReviewMode = 'off', target: Target = 'staging', maxAttemptsPerIssue = 10) {
  if (!['staging', 'production'].includes(target) || !['off', 'dry_run', 'mock'].includes(mode)
    || !Number.isInteger(maxAttemptsPerIssue) || maxAttemptsPerIssue < 1 || maxAttemptsPerIssue > 50) throw new Error('unsupported review mode')
  const recipients = new Map<string, Recipient>()
  const deliveries = new Map<string, Delivery>()
  const issueAttempts = new Map<string, number>()
  // One frozen release per issue; codeCommit also identifies template source.
  // Actual rendering bytes and persistent claim+payload rows remain P1.
  const issuePins = new Map<string, string>()
  const pinIdentity = (issue: ReviewedIssue) => JSON.stringify([issue.release.target,
    issue.release.datasetVersion, issue.release.bundleSha256, issue.release.inventorySha256, issue.release.codeCommit])
  const pinMatches = (issue: ReviewedIssue) => !issuePins.has(issue.weekStart)
    || issuePins.get(issue.weekStart) === pinIdentity(issue)
  const receipts = new Set<string>()
  const suppressions = new Set<string>()
  const addressKey = (id: string, version: string) => JSON.stringify([id, version])
  const matchesTarget = (issue: ReviewedIssue) => issue?.[verified] === true && issue.release.target === target
  const tokens = new Map<string, { id: string; addressVersion: string; expiresAt: number }>()
  const key = (id: string, issue: ReviewedIssue) => JSON.stringify([id, issue.weekStart])
  const cancelPending = (id: string) => {
    for (const [k, d] of deliveries) {
      if (JSON.parse(k)[0] === id && d.status === 'retry') d.status = d.ambiguous ? 'unknown' : 'skipped'
    }
  }
  const eligible = (r: Recipient | undefined) => !!(r?.enabled && r.verified && !r.suppressed
    && r.consentVersion === CONSENT_VERSION && r.addressVersion === r.consentAddressVersion)
  return {
    setMode(next: ReviewMode) {
      if (!['off', 'dry_run', 'mock'].includes(next)) throw new Error('unsupported review mode')
      mode = next
    },
    fixture(id: string, addressVersion: string, verifiedAddress: boolean, locale: Locale = 'en') {
      if (!validId(id) || !validId(addressVersion) || !localeAllowed(locale)) throw new Error('invalid fixture')
      const prior = recipients.get(id)
      const same = prior?.addressVersion === addressVersion
      if (!same || !verifiedAddress) cancelPending(id)
      recipients.set(id, { enabled: !!(prior?.enabled && same && verifiedAddress), verified: verifiedAddress,
        locale, addressVersion, consentVersion: prior?.consentVersion ?? null,
        consentAddressVersion: prior?.consentAddressVersion ?? null, suppressed: suppressions.has(addressKey(id, addressVersion)) })
    },
    consent(id: string, enabled: boolean, version = CONSENT_VERSION) {
      const r = recipients.get(id)
      if (!r || (enabled && (!r.verified || version !== CONSENT_VERSION || r.suppressed))) return false
      r.enabled = enabled
      if (!enabled) cancelPending(id)
      if (enabled) { r.consentVersion = CONSENT_VERSION; r.consentAddressVersion = r.addressVersion }
      return true
    },
    setLocale(id: string, locale: Locale) {
      const r = recipients.get(id)
      if (!r || !localeAllowed(locale)) return false
      r.locale = locale
      return true
    },
    mockToken(token: string, id: string, expiresAt: number) {
      if (!validId(token) || !recipients.has(id) || !Number.isFinite(expiresAt) || tokens.has(token)) return false
      tokens.set(token, { id, addressVersion: recipients.get(id)!.addressVersion, expiresAt }); return true
    },
    unsubscribe(token: string, now: number, method: 'GET' | 'POST') {
      const t = tokens.get(token)
      if (!t || !Number.isFinite(now) || now >= t.expiresAt || recipients.get(t.id)?.addressVersion !== t.addressVersion) return 'invalid'
      if (method === 'GET') return 'confirm'
      if (method !== 'POST') return 'invalid'
      recipients.get(t.id)!.enabled = false
      cancelPending(t.id)
      return 'opted-out'
    },
    attempt(id: string, issue: ReviewedIssue, now: number, outcome: MockOutcome = 'accepted'): AttemptResult {
      if (mode === 'off') return 'off'
      if (!Number.isFinite(now) || !matchesTarget(issue) || !validId(id) || !['accepted','transient','ambiguous','hard_failure'].includes(outcome)) return 'not-eligible'
      const k = key(id, issue)
      const existing = deliveries.get(k)
      const r = recipients.get(id)
      if (!r || !eligible(r)) return 'not-eligible'
      if (existing && existing.status !== 'retry') return 'duplicate'
      if (!pinMatches(issue)) return 'pin-mismatch'
      if (mode === 'dry_run') return 'dry-run'
      if (existing && (now - existing.firstAttempt >= retryWindowMs || now < existing.firstAttempt)) {
        existing.status = 'unknown'; return 'unknown'
      }
      if (existing && existing.addressVersion !== r.addressVersion) { existing.status = 'skipped'; return 'skipped' }
      if (existing && now < existing.nextRetry) return 'not-due'
      const used = issueAttempts.get(issue.weekStart) ?? 0
      if (used >= maxAttemptsPerIssue) return 'budget-exhausted'
      issueAttempts.set(issue.weekStart, used + 1)
      if (!issuePins.has(issue.weekStart)) issuePins.set(issue.weekStart, pinIdentity(issue))
      const record: Delivery = existing ?? (() => {
        const deliveryId = crypto.randomUUID()
        return { deliveryId, idempotencyKey: 'weekly-' + deliveryId,
          fixturePayloadIdentity: JSON.stringify([deliveryId, id, issue.weekStart, pinIdentity(issue), r.locale, r.addressVersion]),
          status: 'retry', attempts: 0, firstAttempt: now, nextRetry: now,
          locale: r.locale, addressVersion: r.addressVersion, ambiguous: false }
      })()
      record.attempts += 1
      record.ambiguous ||= outcome === 'ambiguous'
      if (outcome === 'accepted') record.status = 'accepted'
      else if (outcome === 'hard_failure') record.status = record.ambiguous ? 'unknown' : 'failed'
      else if (record.attempts >= maxAttempts) record.status = (record.ambiguous ? 'unknown' : 'failed')
      else {
        record.status = 'retry'
        record.nextRetry = now + 60_000 * 2 ** (record.attempts - 1)
      }
      deliveries.set(k, record)
      return record.status
    },
    mockEvent(eventId: string, id: string, issue: ReviewedIssue, event: SimulatedEvent) {
      if (!validId(eventId) || receipts.has(eventId) || !matchesTarget(issue) || !pinMatches(issue) || !['delivered','bounced','complained','suppressed'].includes(event)) return false
      const d = deliveries.get(key(id, issue))
      if (!d || !['retry', 'unknown', 'accepted', 'delivered', 'suppressed'].includes(d.status)) return false
      receipts.add(eventId)
      if (event === 'delivered') {
        if (d.status !== 'suppressed') d.status = 'delivered'
      } else {
        d.status = 'suppressed'
        suppressions.add(addressKey(id, d.addressVersion))
        const r = recipients.get(id)
        // A prior address's bounce must not suppress a newly verified address.
        if (r && d.addressVersion === r.addressVersion) r.suppressed = true
      }
      return true
    },
    inspect(id: string, issue: ReviewedIssue) {
      if (!matchesTarget(issue) || !pinMatches(issue)) return null
      const record = deliveries.get(key(id, issue))
      return record ? Object.freeze({ ...record }) : null
    },
  }
}
