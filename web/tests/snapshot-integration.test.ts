import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { MarketJob } from '../src/data/types'
import { knownPostedDate, matchesPostedDate } from '../src/features/market/criteria'
import { recentMarketRange, viewFilter } from '../src/features/market/marketHistory'
import { readTabSnapshotSaves } from '../src/data/tabSnapshotSaves'
const job = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json',import.meta.url),'utf8')).market_jobs[0] as MarketJob
describe('V0.3.1 boundary tests (isolated fixtures)',()=>{
  it('includes both six-month bounds and prioritizes known publication dates',()=>{
    const range=recentMarketRange('2026-12-22')
    for(const [date,expected] of [['2026-06-21',false],['2026-06-22',true],['2026-06-23',true],['2026-12-22',true],['2026-12-23',false]] as const){
      expect(matchesPostedDate({...job,posted_date:date,posted_precision:'date',first_seen_at:'2026-12-22T20:00:00Z'},range)).toBe(expected)
    }
  })
  it('uses the Toronto collection day for unknown publication dates only in the default window',()=>{
    const range=recentMarketRange('2026-12-22')
    const unknown={...job,posted_date:null,posted_at:null,posted_precision:'unknown'} as const
    for(const [firstSeen,expected] of [
      ['2026-06-22T03:59:59Z',false],
      ['2026-06-22T04:00:00Z',true],
      ['2026-12-23T04:59:59Z',true],
      ['2026-12-23T05:00:00Z',false],
      ['invalid',false],
    ] as const){
      const posting={...unknown,first_seen_at:firstSeen}
      expect(matchesPostedDate(posting,range)).toBe(expected)
      expect(knownPostedDate(posting)).toBeNull()
    }
    const posting={...unknown,first_seen_at:'2026-12-22T16:00:00Z'}
    for(const query of ['from=2026-06-22','to=2026-12-22','from=2026-06-22&to=2026-12-22']){
      expect(matchesPostedDate(posting,viewFilter(new URLSearchParams(query),'2026-12-22'))).toBe(false)
    }
    expect(matchesPostedDate(posting,viewFilter(new URLSearchParams('dates=all'),'2026-12-22'))).toBe(true)
  })
  const store = (pairs: Record<string,string>) => ({
    getItem:(k:string)=>pairs[k]??null,key:(i:number)=>Object.keys(pairs)[i]??null,length:Object.keys(pairs).length
  })
  const a='utsc.overview.tab.'
  it('carries stable IDs from nearest previous same identity and not other accounts',()=>{
    const s=store({[a+'user.A.2.0.20261221']:'["old-stable"]',[a+'user.A.2.0.20261220']:'["older"]',[a+'user.B.2.0.20261221']:'["private-other"]',[a+'user.A.2.0.20261223']:'["future"]'})
    expect(readTabSnapshotSaves(s,'user.A.2.0.20261222')).toEqual(['old-stable'])
    expect(readTabSnapshotSaves(s,'guest.2.0.20261222')).toEqual([])
    expect(readTabSnapshotSaves(s,'user.A.demo')).toEqual([])
  })
  it('never resurrects an explicitly removed current save',()=>{
    const s=store({[a+'guest.2.0.20261220']:'["old"]',[a+'guest.2.0.20261222']:'[]'})
    expect(readTabSnapshotSaves(s,'guest.2.0.20261222')).toEqual([])
  })
})
