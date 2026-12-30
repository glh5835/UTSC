import { describe, expect, it } from 'vitest'
import { editionBoundary, editionNoticeGroups, eventEditions } from '../src/features/weekly/eventEdition'
import type { EventUpdate } from '../src/features/weekly/eventUpdates'

const event = (id: string, publication?: string | null, seriesId?: string): EventUpdate => ({
  id, revisionKey: id + ':1', title:id, firstPublishedAt: publication, seriesId,
  start:'2027-03-31', end:null,deadline:null,timezone:'America/Toronto', sourceUrl:'https://example.org',registrationUrl:null,
  types:[],topics:[],location:null,organizer:null,eligibility:null,
})
const now = new Date('2027-01-05T15:00:00Z')
const old = '2026-12-30T00:00:00Z'
const current = '2027-01-03T01:00:00Z'
const next = '2027-01-05T00:00:00Z'
describe('Monday & Thursday editions',()=>{
  it('cuts at Toronto midnight in winter and summer including the DST transition',()=>{
    expect(editionBoundary(new Date('2027-01-04T04:59:59Z')).start.toISOString()).toBe('2026-12-31T05:00:00.000Z')
    expect(editionBoundary(new Date('2027-01-04T05:00:00Z')).start.toISOString()).toBe('2027-01-04T05:00:00.000Z')
    const spring=editionBoundary(new Date('2027-03-15T04:00:00Z'))
    expect(spring.start.toISOString()).toBe('2027-03-15T04:00:00.000Z')
    expect(spring.previous.toISOString()).toBe('2027-03-11T05:00:00.000Z')
    const fall=editionBoundary(new Date('2027-11-08T05:00:00Z'))
    expect(fall.start.toISOString()).toBe('2027-11-08T05:00:00.000Z')
    expect(fall.previous.toISOString()).toBe('2027-11-04T04:00:00.000Z')
  })
  it('holds between issues and includes exact cutoff, rejects unknown/malformed dates',()=>{
    const groups=[[event('old',old)],[event('new',current)],[event('cut','2027-01-04T05:00:00.000Z')],[event('wait',next)],
      [event('unknown')],[event('invalid','2027-02-30T00:00:00Z')],[event('null',null)]]
    const issue=eventEditions(groups,now,{selected:true})
    expect(issue.groups.flat().map(e=>e.id)).toEqual(['old','new','cut'])
    expect(issue.newGroups.flat().map(e=>e.id)).toEqual(['new','cut'])
    expect(issue.unknownCount).toBe(3)
    expect(eventEditions(groups,new Date('2027-01-07T05:00:00Z'),{selected:true}).groups.flat().map(e=>e.id)).toEqual(['old','new','cut','wait'])
  })
  it('keeps fixed ordering for same issue, prioritizes newly published and excludes recent series',()=>{
    const pool=[...Array.from({length:14},(_,i)=>[event('old'+i,old)]),[event('new',current)],[event('s1',old,'post:a'),event('s2',current,'post:a')]]
    const opt={selected:false,recentGroups:[[event('s3',old,'post:a')],[event('old1',old)]]}
    const first=eventEditions(pool,now,opt).groups
    expect(first).toHaveLength(10)
    expect(first[0][0].id).toBe('new')
    expect(first.flat().map(e=>e.id)).not.toContain('old1')
    expect(first.flat().map(e=>e.id)).not.toContain('s1')
    expect(eventEditions([...pool].reverse(),new Date('2027-01-06T23:00:00Z'),opt).groups).toEqual(first)
    expect(eventEditions(pool,now,{...opt,selected:true}).groups).toHaveLength(16)
  })
  it('reflects changed details immediately, drops closed records, holds newly published sessions',()=>{
    const a=event('a',old,'post:a'), b=event('b',next,'post:a')
    const changed={...a,title:'Revised',revisionKey:'a:2'}
    expect(eventEditions([[changed,b]],now,{selected:true}).groups).toEqual([[changed]])
    expect(eventEditions([],now,{selected:true}).groups).toEqual([])
  })
})
describe('edition notice acceptance', () => {
  it('notifies only newly published in the issue and not subsequent revisions or old acknowledgments', () => {
    const a = event('a',current), b = event('b',next), c = event('c',old)
    const groups = [[a],[b],[c]]
    const first = editionNoticeGroups(groups,now,[])
    expect(first.flat().map(e=>e.id)).toEqual(['a'])
    const revised = {...a, revisionKey:'a:2',title:'Time changed'}
    expect(editionNoticeGroups([[revised],[b],[c]],now,[first[0][0].revisionKey])).toEqual([])
    expect(editionNoticeGroups([[revised]],now,['a:1'])).toEqual([])
    expect(editionNoticeGroups(groups,new Date('2027-01-07T05:00:00Z'),[]).flat().map(e=>e.id)).toEqual(['b'])
  })
})
it('does not let a new same-post session piggyback an old session; removing the head keeps its series identity', () => {
  const a = event('s1',old,'post:s'), b = event('s2',old,'post:s'), late = event('s3',next,'post:s')
  const other = [event('other',old)]
  const before = eventEditions([[a,b,late],other],now,{selected:true}).groups
  expect(before[0]).toEqual([a,b])
  const after = eventEditions([[b,late],other],now,{selected:false,recentGroups:[[a]]}).groups
  expect(after).toEqual([other])
  expect(editionNoticeGroups([[a,late]],now,[])).toEqual([])
})
