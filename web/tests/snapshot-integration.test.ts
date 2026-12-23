import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { MarketJob } from '../src/data/types'
import { EMPTY_FILTER, matchesPostedDate } from '../src/features/market/criteria'
import { quarterEnding } from '../src/features/market/marketHistory'
import { readTabSnapshotSaves } from '../src/data/tabSnapshotSaves'
const job = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json',import.meta.url),'utf8')).market_jobs[0] as MarketJob
describe('V0.3.1 boundary tests (isolated fixtures)',()=>{
  it('includes both bounds and excludes before, future and missing dates',()=>{
    const range={...EMPTY_FILTER,...quarterEnding('2026-12-22')}
    for(const [date,expected] of [['2026-09-21',false],['2026-09-22',true],['2026-09-23',true],['2026-12-22',true],['2026-12-23',false],[null,false]] as const){
      expect(matchesPostedDate({...job,posted_date:date,posted_precision:date?'date':'unknown'},range)).toBe(expected)
    }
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
