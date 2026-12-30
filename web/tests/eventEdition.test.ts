import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { editionBoundary, editionNoticeGroups, eventEditions, fetchEditionManifest, validateEditionManifest,
  type EditionManifest } from '../src/features/weekly/eventEdition'
import type { EventUpdate } from '../src/features/weekly/eventUpdates'

interface ReaderCase {
  id: string; manifest: string | null; now: string; live_ids?: string[]
  expected_visible_ids?: string[]; expected_new_ids: string[]; excluded_ids?: string[]
  expected_unavailable?: boolean; actual_recent_group_ids?: string[]
  expected_excluded_untagged?: string[]; expect_tagged_keeps?: string[]
  untagged_count?: number; series?: Record<string,string>
}
const fixture = JSON.parse(readFileSync(new URL('./fixtures/event-edition-contract.json', import.meta.url),'utf8')) as {
  manifests: Record<string, EditionManifest>; reader_cases: ReaderCase[]
  invalid_cases: {case:string;base:string;patch?:Record<string,unknown>;request_edition?:string;replace_members?:unknown[]}[]
  time_boundaries: {local_edition:string;cutoff:string}[]
}
const event = (id:string, seriesId?: string): EventUpdate => ({
  id, revisionKey: id + ':1', title:id, seriesId: seriesId ?? 'event:' + id,
  start:'2027-03-31', end:null,deadline:null,timezone:'America/Toronto', sourceUrl:'https://example.org',registrationUrl:null,
  types:[],topics:[],location:null,organizer:null,eligibility:null,
})
const ids = (groups: readonly (readonly EventUpdate[])[]) => groups.flat().map(e => e.id).sort()
const groupsOf = (liveIds: string[], series: Record<string,string> = {}) => {
  const groups = new Map<string, EventUpdate[]>()
  for (const id of liveIds) {
    const item = event(id, series[id])
    const key = item.seriesId!
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups.values()]
}
describe('shared edition cutoff/schema fixtures', () => {
  it.each(fixture.time_boundaries)('cuts at Toronto midnight on $local_edition including DST', row => {
    const at = new Date(row.cutoff)
    expect(editionBoundary(at).id).toBe(row.local_edition)
    expect(editionBoundary(at).start.getTime()).toBe(at.getTime())
    expect(editionBoundary(new Date(at.getTime()-1)).id).not.toBe(row.local_edition)
  })
  it.each(Object.entries(fixture.manifests))('accepts shared manifest %s', (_, manifest) => {
    expect(validateEditionManifest(manifest,'staging',manifest.edition_id)).toEqual(manifest)
  })
  it.each(fixture.invalid_cases)('rejects $case', row => {
    const base = fixture.manifests[row.base]
    const bad = { ...base, ...row.patch, ...(row.replace_members ? {members:row.replace_members} : {}) }
    expect(validateEditionManifest(bad,'staging',row.request_edition ?? base.edition_id)).toBeNull()
  })
  it('accepts genuine fractional evidence before cutoff but rejects exact or just-after cutoff', () => {
    const base = fixture.manifests.monday
    const member = base.members.find(m => m.first_admitted_edition === base.edition_id)!
    for (const [available, ok] of [
      ['2027-01-04T04:59:59.999999999Z',true],['2027-01-04T05:00:00Z',false],
      ['2027-01-04T05:00:00.000000001Z',false],['2027-02-30T04:59:59.1Z',false],
    ] as const) expect(!!validateEditionManifest({...base,members:[{...member,evidence_available_at:available}]},'staging',base.edition_id)).toBe(ok)
    expect(validateEditionManifest({...base,members:[{...member,first_published_at:'2027-01-04T04:59:59.001000001Z',
      evidence_available_at:'2027-01-04T04:59:59.001Z'}]},'staging',base.edition_id)).toBeNull()
  })
})

describe('sealed membership and current live reviewed rows', () => {
  it.each(fixture.reader_cases.filter(row => !row.expected_unavailable && !row.actual_recent_group_ids))('$id', row => {
    const manifest = fixture.manifests[row.manifest!]
    const now = new Date(row.now)
    const groups = groupsOf(row.live_ids ?? [], row.series)
    const issue = eventEditions(groups,now,manifest,{selected:true})
    if (row.expected_visible_ids) expect(ids(issue.groups)).toEqual([...row.expected_visible_ids].sort())
    for (const id of row.excluded_ids ?? []) expect(ids(issue.groups)).not.toContain(id)
    expect(ids(issue.newGroups)).toEqual([...row.expected_new_ids].sort())
    const first = editionNoticeGroups(groups,now,manifest,[])
    expect(ids(first)).toEqual([...row.expected_new_ids].sort())
    expect(editionNoticeGroups(groups,now,manifest,first.flat().map(e=>e.revisionKey))).toEqual([])
  })
  it('uses actual visible Recent Practice series, not chronological approximation and keeps tagged overlaps', () => {
    const row = fixture.reader_cases.find(c=>c.actual_recent_group_ids)!
    const manifest = fixture.manifests[row.manifest!], now = new Date(row.now)
    const groups = groupsOf(row.live_ids!,row.series)
    const options = {selected:false,recentSeriesIds:row.actual_recent_group_ids}
    const first = eventEditions(groups,now,manifest,options).groups
    expect(first).toHaveLength(row.untagged_count!)
    for (const excluded of row.expected_excluded_untagged!) expect(ids(first)).not.toContain(excluded)
    const tagged = ids(eventEditions(groups,now,manifest,{...options,selected:true}).groups)
    for (const kept of row.expect_tagged_keeps!) expect(tagged).toContain(kept)
    expect(eventEditions([...groups].reverse(),new Date('2027-01-06T23:00:00Z'),manifest,options).groups).toEqual(first)
    // With only A/B/C/D, the replacement C must remain eligible even
    // though a parallel earliest-three computation would have excluded C.
    const four = groups.filter(g => ['club_history_a','club_history_b','club_history_c','club_session_early_20270109'].includes(g[0].id))
    expect(ids(eventEditions(four,now,manifest,options).groups)).toContain('club_history_c')
  })
  it('fails closed for missing or previous manifest; never derives membership from live additions', () => {
    const now = new Date('2027-01-07T06:00:00Z')
    const live = groupsOf(['club_history_a','club_late_evidence'])
    for (const manifest of [null,fixture.manifests.monday]) {
      expect(eventEditions(live,now,manifest,{selected:false}).groups).toEqual([])
      expect(editionNoticeGroups(live,now,manifest,[])).toEqual([])
    }
  })
  it('changes title/time from live row immediately, does not repeat acknowledged or legacy ID', () => {
    const now = new Date('2027-01-05T15:00:00Z'), manifest = fixture.manifests.monday
    const id = 'club_session_early_20270109'
    const fresh = event(id), changed = {...fresh, title:'Revised', start:'2027-04-01',revisionKey:id+':2'}
    expect(eventEditions([[changed]],now,manifest,{selected:true}).groups).toEqual([[changed]])
    const [notice] = editionNoticeGroups([[fresh]],now,manifest,[])
    expect(editionNoticeGroups([[changed]],now,manifest,[notice[0].revisionKey])).toEqual([])
    expect(editionNoticeGroups([[changed]],now,manifest,[id+':1'])).toEqual([])
  })
  it('puts first-admitted new groups before stable reserves and caps untagged at ten', () => {
    const row=fixture.reader_cases.find(c=>c.id==='mono_live_late_absent')!
    const groups=groupsOf(row.live_ids!), now=new Date(row.now), manifest=fixture.manifests.monday
    const issue=eventEditions(groups,now,manifest,{selected:false})
    expect(issue.groups).toHaveLength(10)
    expect(issue.groups[0][0].id).toBe('club_session_early_20270109')
  })
})

describe('sealed route client boundary', () => {
  const good=fixture.manifests.monday
  const response = (value: unknown, headers: Record<string,string> = {'Content-Type':'application/json','X-Career-Prereq-Edition':'sealed-v1'},status=200) =>
    new Response(JSON.stringify(value),{status,headers})
  it('requires same-origin endpoint path, no credentials or redirects', async () => {
    const fetcher=vi.fn(async()=>response(good))
    expect(await fetchEditionManifest('staging',good.edition_id,undefined,fetcher)).toEqual(good)
    expect(fetcher).toHaveBeenCalledWith('/event-editions/v1/2027-01-04.json',expect.objectContaining({
      credentials:'omit',cache:'no-store',redirect:'error'
    }))
  })
  it('refuses static JSON without header, SPA fallback, 404, wrong target, wrong issue or oversized body', async () => {
    const bad = [response(good,{'Content-Type':'application/json'}),
      response(good,{'Content-Type':'text/html','X-Career-Prereq-Edition':'sealed-v1'}),
      response(good,{},404), response({...good,target:'production'}),
      response(fixture.manifests.bootstrap),
      response(good,{'Content-Type':'application/json','X-Career-Prereq-Edition':'sealed-v1','Content-Length':'1048577'})]
    for (const reply of bad) expect(await fetchEditionManifest('staging',good.edition_id,undefined,async()=>reply)).toBeNull()
  })
})
