import { describe, expect, it } from 'vitest'
import { editionBoundary, editionNoticeGroups, eventEditions } from '../src/features/weekly/eventEdition'
import type { EventUpdate } from '../src/features/weekly/eventUpdates'
const row = (id: string, seriesId = 'event:' + id): EventUpdate => ({
  id, revisionKey: id + ':1', title:id, seriesId, start:'2027-03-31', end:null,deadline:null,
  timezone:'America/Toronto', sourceUrl:'https://example.org',registrationUrl:null, types:[],topics:[],location:null,organizer:null,eligibility:null,
})
const groups = [ [row('old')], [row('before')], [row('at')], [row('tuesday')], [row('null')], [row('bad')], [row('older')] ]
const times = { before:'2027-01-04T04:59:59Z', at:'2027-01-04T05:00:00Z', tuesday:'2027-01-05T14:00:00Z', null:null, bad:'invalid', older:'2026-12-31T04:59:59Z' }
const mon = new Date('2027-01-04T06:00:00Z'), thurs = new Date('2027-01-07T05:00:00Z')
const ids = (groups: readonly (readonly EventUpdate[])[]) => groups.flat().map(e=>e.id)
describe('approval time editions',()=>{
  it.each([['2027-01-04','2027-01-04T05:00:00Z'],['2027-01-07','2027-01-07T05:00:00Z'],['2027-03-15','2027-03-15T04:00:00Z'],['2027-11-08','2027-11-08T05:00:00Z']])('cuts at Toronto midnight %s', (id,cutoff)=>{
    const at = new Date(cutoff)
    expect(editionBoundary(at).id).toBe(id)
    expect(editionBoundary(at).start.toISOString()).toBe(at.toISOString())
    expect(editionBoundary(new Date(at.getTime()-1)).id).not.toBe(id)
  })
  it('retains old records, delays post-cutoff approvals, and never manufactures missing timestamps',()=>{
    const monday=eventEditions(groups,mon,times,{selected:true})
    expect(ids(monday.groups)).toEqual(['old','before','older'])
    expect(ids(monday.newGroups)).toEqual(['before'])
    const thursday=eventEditions(groups,thurs,times,{selected:true})
    expect(ids(thursday.groups)).toEqual(['old','before','at','tuesday','older'])
    expect(ids(thursday.newGroups)).toEqual(['at','tuesday'])
    expect(eventEditions(groups,mon,undefined,{selected:true}).groups).toEqual([])
  })
  it('can admit a delayed publish whose approval preceded cutoff, without claiming exact public time',()=>{
    const published=groups.filter(g=>g[0].id!=='before')
    expect(editionNoticeGroups(published,mon,times,[])).toEqual([])
    expect(ids(editionNoticeGroups(groups,mon,times,[]))).toEqual(['before'])
    expect(editionNoticeGroups(groups,mon,times,['before:edition-2027-01-04'])).toEqual([])
    expect(editionNoticeGroups(groups,mon,times,['before:1'])).toEqual([])
    expect(ids(editionNoticeGroups(groups,thurs,times,[]))).toEqual(['at','tuesday'])
  })
  it('prioritizes new, deterministically fills ten, excludes actual displayed series only when untagged',()=>{
    const all=[[row('before')], [row('series_a','post:X'),row('series_b','post:X')], ...Array.from({length:13},(_,i)=>[row('history'+i)])]
    const options={selected:false,recentSeriesIds:['post:X','event:history0','event:history1']}
    const result=eventEditions(all,mon,times,options)
    expect(result.groups).toHaveLength(10)
    expect(result.groups[0][0].id).toBe('before')
    expect(ids(result.groups)).not.toContain('series_b')
    expect(ids(result.groups)).not.toContain('history0')
    expect(eventEditions([...all].reverse(),mon,times,options).groups).toEqual(result.groups)
    expect(eventEditions(all,mon,times,{...options,selected:true}).groups).toEqual(all)
    const remaining=all.filter(g=>g[0].id!=='before')
    expect(ids(eventEditions(remaining,mon,times,options).groups)).not.toContain('before')
  })

  it('displays the default selection by newness and the civil date of the first eligible session', () => {
    const at = (id: string, start: string, details: Partial<EventUpdate> = {}): EventUpdate =>
      ({ ...row(id), start, ...details })
    const schedule = [
      [at('new-later', '2027-01-20')],
      [at('tokyo', '2027-01-06T00:15:00+09:00', { timezone: 'Asia/Tokyo' })],
      [at('new-sooner', '2027-01-09')],
      [
        at('series-pending', '2027-01-04', { seriesId: 'post:multiple' }),
        at('series-next', '2027-01-07', { seriesId: 'post:multiple' }),
        at('series-later', '2027-01-24', { seriesId: 'post:multiple' }),
      ],
      [at('toronto', '2027-01-05T21:30:00-05:00')],
      [at('ongoing', '2027-01-03', { end: '2027-01-06' })],
    ]
    const approvals = {
      'new-later': '2027-01-04T04:59:59Z',
      'new-sooner': '2026-12-31T06:00:00Z',
      'series-pending': '2027-01-04T05:00:00Z',
    }

    const result = eventEditions(schedule, mon, approvals, { selected: false })

    expect(result.groups.map(group => group[0].id)).toEqual([
      'new-sooner', 'new-later', 'ongoing', 'toronto', 'tokyo', 'series-next',
    ])
    expect(ids(result.newGroups)).toEqual(['new-sooner', 'new-later'])
    expect(result.groups[5].map(item => item.id)).toEqual(['series-next', 'series-later'])
    expect(result.excludedCount).toBe(1)
    expect(schedule[3][0].id).toBe('series-pending')
  })
})
