import type { EventUpdate } from './eventUpdates'
import { localDay } from '../opportunities/criteria'

const TORONTO = 'America/Toronto'
const DAY = 86_400_000
export type EditionTarget = 'staging' | 'production'
export type EditionMember = {
  opportunity_id: string
  first_admitted_edition: string | null
  first_published_at: string | null
  evidence_available_at: string | null
}
export interface EditionManifest {
  schema_version: 1
  target: EditionTarget
  edition_id: string
  cutoff_at: string
  previous_edition_id: string | null
  bootstrap: boolean
  source_pin: {
    datasetVersion: string; contractCommit: string; archiveSha256: string
    bundleSha256: string; inventorySha256: string
  }
  source_code_commit: string
  members: EditionMember[]
}

/** Convert a Toronto civil midnight to UTC, DST safe. */
function midnight(date: Date): Date {
  const day = date.toISOString().slice(0, 10)
  let low = date.getTime() - DAY, high = date.getTime() + DAY
  while (high - low > 1000) {
    const mid = Math.floor((low + high) / 2000) * 1000
    if (localDay(new Date(mid), TORONTO) < day) low = mid
    else high = mid
  }
  return new Date(high)
}
export function editionBoundary(now: Date) {
  const date = new Date(localDay(now, TORONTO) + 'T00:00:00Z')
  const dow = date.getUTCDay()
  const daysSinceMonday = (dow + 6) % 7
  const since = daysSinceMonday < 3 ? daysSinceMonday : daysSinceMonday - 3
  const start = new Date(date.getTime() - since * DAY)
  const monday = start.getUTCDay() === 1
  return {
    id: start.toISOString().slice(0, 10),
    start: midnight(start),
    previous: midnight(new Date(start.getTime() - (monday ? 4 : 3) * DAY)),
    next: midnight(new Date(start.getTime() + (monday ? 3 : 4) * DAY)),
  }
}
function editionDate(id: unknown): Date | null {
  if (typeof id !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(id)) return null
  const day = new Date(id + 'T00:00:00Z')
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0,10) === id &&
    [1,4].includes(day.getUTCDay()) ? day : null
}
function instant(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)) return NaN
  const at = Date.parse(value)
  return Number.isFinite(at) && new Date(at).toISOString().replace('.000Z','Z') === value ? at : NaN
}
/** Exact UTC ordering at up to nanosecond precision; Date.parse alone truncates
 * sub-millisecond evidence and could accept an observation just after cutoff. */
function evidenceKey(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const parts = value.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/)
  if (!parts || !Number.isFinite(instant(parts[1] + 'Z'))) return null
  return parts[1] + '.' + (parts[2] ?? '').padEnd(9, '0')
}
function fields(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}
function hex(value: unknown, size: 40 | 64) {
  return typeof value === 'string' && value.length === size && /^[0-9a-f]+$/.test(value)
}

/** Validate the immutable manifest from the authoritative same-origin route.
 * The writer/route is responsible for authenticating evidence and sealing; these
 * structural checks do not confer publication trust on arbitrary client JSON.
 * Never require equality with the current live bundle pin: immediate cancellations,
 * changed dates and deadlines must still come from the latest reviewed rows. */
export function validateEditionManifest(value: unknown, target: EditionTarget, id: string): EditionManifest | null {
  if (!fields(value, ['schema_version','target','edition_id','cutoff_at','previous_edition_id','bootstrap','source_pin','source_code_commit','members']) ||
      value.schema_version !== 1 || value.target !== target || value.edition_id !== id ||
      typeof value.bootstrap !== 'boolean' || !hex(value.source_code_commit, 40)) return null
  const day = editionDate(id)
  if (!day || instant(value.cutoff_at) !== midnight(day).getTime()) return null
  const previous = value.previous_edition_id
  if (value.bootstrap !== (previous === null) || (previous !== null && (!editionDate(previous) || String(previous) >= id))) return null
  const pin = value.source_pin
  if (!fields(pin, ['datasetVersion','contractCommit','archiveSha256','bundleSha256','inventorySha256']) ||
      typeof pin.datasetVersion !== 'string' || !/^[1-9]\d*\.\d+\.\d+$/.test(pin.datasetVersion) ||
      !hex(pin.contractCommit,40) || !hex(pin.archiveSha256,64) || !hex(pin.bundleSha256,64) || !hex(pin.inventorySha256,64)) return null
  if (!Array.isArray(value.members) || value.members.length > 20000) return null
  const ids = new Set<string>()
  for (const row of value.members) {
    if (!fields(row, ['opportunity_id','first_admitted_edition','first_published_at','evidence_available_at']) ||
        typeof row.opportunity_id !== 'string' || !row.opportunity_id.trim() ||
        new TextEncoder().encode(row.opportunity_id).byteLength > 256 || /[\u0000-\u001f\u007f-\u009f]/.test(row.opportunity_id) ||
        row.opportunity_id.trim() !== row.opportunity_id || ids.has(row.opportunity_id)) return null
    ids.add(row.opportunity_id)
    const admitted = row.first_admitted_edition
    if (admitted === null) {
      if (row.first_published_at !== null || row.evidence_available_at !== null) return null
      continue
    }
    const admission = editionDate(admitted)
    if (!admission || value.bootstrap || String(admitted) > id ||
        (admitted !== id && (previous === null || String(admitted) > String(previous)))) return null
    const publishedAt = evidenceKey(row.first_published_at), availableAt = evidenceKey(row.evidence_available_at)
    const admissionCutoff = evidenceKey(midnight(admission).toISOString())!
    // Store timestamps at conservative precision. Equality is not proof that
    // evidence existed before the cutoff; exact or fractional later fails closed.
    if (!publishedAt || !availableAt || publishedAt > availableAt || availableAt >= admissionCutoff) return null
  }
  return value as unknown as EditionManifest
}

const SOURCE_HEADER = 'X-Career-Prereq-Edition'
const MAX_BODY = 1024 * 1024
/** This authenticated-by-origin route must be installed by the release owner.
 * A missing route, SPA fallback, static fixture, redirect or malformed reply
 * never falls back to timestamps in the live data package. */
export async function fetchEditionManifest(target: EditionTarget, id: string, signal?: AbortSignal,
  fetcher: typeof fetch = fetch): Promise<EditionManifest | null> {
  if (!editionDate(id)) return null
  const response = await fetcher('/event-editions/v1/' + id + '.json', {
    signal, credentials: 'omit', cache: 'no-store', redirect: 'error',
    headers: { Accept: 'application/json' },
  })
  if (response.status !== 200 || response.redirected || response.headers.get(SOURCE_HEADER) !== 'sealed-v1' ||
      !/^application\/json(?:\s*;|$)/i.test(response.headers.get('Content-Type') ?? '') ||
      Number(response.headers.get('Content-Length')) > MAX_BODY) {
    await response.body?.cancel().catch(() => {})
    return null
  }
  return validateEditionManifest(await parseBoundedJSON(response, MAX_BODY), target, id)
}

/** Decode a small trusted-route JSON response without first allocating an
 * unbounded body; content-length may be absent. */
export async function parseBoundedJSON(response: Response, maxBytes: number): Promise<unknown> {
  const reader = response.body?.getReader()
  if (!reader) return null
  try {
    const decode = new TextDecoder('utf-8', { fatal: true })
    let body = '', size = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) { await reader.cancel(); return null }
      body += decode.decode(value, { stream: true })
    }
    body += decode.decode()
    return JSON.parse(body)
  } catch {
    await reader.cancel().catch(() => {})
    return null
  } finally { reader.releaseLock() }
}

function groupKey(group: readonly EventUpdate[]) { return group[0]?.seriesId ?? 'event:' + group[0]?.id }
function hash(value: string) {
  let n = 2166136261
  for (let i = 0; i < value.length; i++) n = Math.imul(n ^ value.charCodeAt(i), 16777619)
  return n >>> 0
}

/** Restrict membership to the sealed IDs; intersect before grouping/rendering.
 * Current reviewed groups remain the only source for content and availability.
 * A manifest from any other issue produces no results. */
export function eventEditions(groups: readonly (readonly EventUpdate[])[], now: Date, manifest: EditionManifest | null, options: {
  selected: boolean; recentSeriesIds?: readonly string[]
}) {
  const edition = editionBoundary(now)
  const members = new Map(manifest?.edition_id === edition.id ? manifest.members.map(row => [row.opportunity_id, row]) : [])
  let excludedCount = 0
  const eligible = groups.map(group => group.filter(event => {
    if (!members.has(event.id)) { excludedCount++; return false }
    return true
  })).filter(group => group.length)
  const isNew = (group: readonly EventUpdate[]) => group.some(e => members.get(e.id)?.first_admitted_edition === edition.id)
  if (options.selected) return { edition, excludedCount, groups: eligible, newGroups: eligible.filter(isNew) }
  const excluded = new Set(options.recentSeriesIds ?? [])
  const remaining = eligible.filter(group => !excluded.has(groupKey(group)))
  remaining.sort((a,b) => Number(isNew(b)) - Number(isNew(a)) ||
    hash(edition.id + ':' + groupKey(a)) - hash(edition.id + ':' + groupKey(b)) ||
    groupKey(a).localeCompare(groupKey(b)))
  const visible = remaining.slice(0,10)
  return { edition, excludedCount, groups: visible, newGroups: visible.filter(isNew) }
}

/** Notice keys are for first admission, never subsequent revisions or backfill.
 * Legacy acknowledgments suppress the stable ID; an edition key suppresses
 * retries only for the same issue. */
export function editionNoticeGroups(groups: readonly (readonly EventUpdate[])[], now: Date, manifest: EditionManifest | null, seen: readonly string[]) {
  const { edition, groups: eligible } = eventEditions(groups, now, manifest, { selected: true })
  const fresh = new Set(manifest?.edition_id === edition.id && !manifest.bootstrap ?
    manifest.members.filter(row => row.first_admitted_edition === edition.id).map(row => row.opportunity_id) : [])
  const confirmed = new Set(seen)
  const oldSeen = new Set(seen.filter(key => /:\d+$/.test(key)).map(key => key.replace(/:\d+$/, '')))
  const suffix = ':edition-' + edition.id
  return eligible.map(group => group.filter(item => fresh.has(item.id) && !oldSeen.has(item.id) && !confirmed.has(item.id + suffix))
    .map(item => ({ ...item, revisionKey: item.id + suffix }))).filter(group => group.length)
}
