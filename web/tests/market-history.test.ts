import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { MarketJob, UtscBundle } from '../src/data/types'
import { EMPTY_FILTER } from '../src/features/market/criteria'
import { digest, digestIssues, digestPeriod, digestPresentation, history, marketDay, quarterEnding, skillPairs, viewFilter } from '../src/features/market/marketHistory'
import en from '../src/i18n/en'
import fr from '../src/i18n/fr'

const fixture: UtscBundle = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8'))
function job(key: string, date: string, technical: string[], soft: string[] = []): MarketJob {
  return { ...fixture.market_jobs[0], job_key: key, role_id: 'data_analyst', role_classification_status: 'classified',
    career_level: 'entry_level', career_level_status: 'classified', description_analyzable: true,
    posted_date: date, posted_precision: 'date', technical_skill_ids: technical, soft_skill_ids: soft }
}
describe('market history', () => {
  it('uses the Toronto calendar day in production and clamps month ends', () => {
    expect(marketDay(fixture, false, new Date('2026-12-03T01:00:00Z'))).toBe('2026-12-02')
    expect(quarterEnding('2024-05-31').postedFrom).toBe('2024-02-29')
    expect(viewFilter(new URLSearchParams('role=data_analyst'), '2026-12-02').postedFrom).toBe('2026-09-02')
    expect(viewFilter(new URLSearchParams('dates=all'), '2026-12-02').postedFrom).toBeNull()
    expect(viewFilter(new URLSearchParams('from=2025-01-01'), '2026-12-02').postedTo).toBeNull()
  })
  it('counts a pair once per analyzable description across both skill arrays', () => {
    const jobs = [job('a','2026-10-31',['sql','python'],['sql']), job('b','2026-11-01',['sql']),
      {...job('c','2026-11-02',['sql','python']), description_analyzable:false}]
    expect(skillPairs(jobs)).toEqual([{ids:['python','sql'],n:1,d:2}])
  })
  it('keeps missing months distinct from measured rates and uses the entire filtered sample for ranking', () => {
    const bundle = {...fixture, market_jobs: [job('a','2026-10-31',['sql']), job('b','2026-12-01',['python']),
      job('c','2026-12-01',['sql']), {...job('d','2026-10-30',['sql']),posted_precision:'unknown' as const}]}
    const series = history(bundle, {...EMPTY_FILTER, postedFrom:'2026-10-01',postedTo:'2026-12-01'})
    expect(series.months.map(m => m.stats.d)).toEqual([1,0,2])
    expect(series.total.technical[0]).toEqual({skillId:'sql',n:2,rate:2/3})
    expect(series.months[1].stats.technical[0].rate).toBeNull()
  })
  it('keeps five-day issues fixed across month boundaries and compares percentage points', () => {
    const asOf='2026-12-02', current=digestPeriod(asOf), prior=digestPeriod(asOf,1)
    const after=new Date(current.postedTo+'T00:00:00Z')
    after.setUTCDate(after.getUTCDate()+1)
    expect(digestPeriod(after.toISOString().slice(0,10))).toEqual(current)
    expect(digestPeriod(new Date(after.valueOf()+5*86400000).toISOString().slice(0,10),1)).toEqual(current)
    const result=digest({...fixture,market_jobs:[job('a',prior.postedTo,['python']),job('b',current.postedFrom,['sql']),job('c',current.postedTo,[])]},asOf)
    expect(result).toMatchObject({count:2,analyzable:2,previousAnalyzable:1,comparable:true,gains:[{id:'sql',points:50}]})
    expect(digest({...fixture,market_jobs:[]},asOf).comparable).toBe(false)
  })
  it('preserves issue totals while distinguishing sample size from date coverage', () => {
    const asOf = '2026-12-02'
    const current = digestPeriod(asOf)
    const previous = digestPeriod(asOf, 1)
    const manifest = { ...fixture.manifest, run_status: 'complete' as const,
      generated_at: asOf + 'T01:00:00Z', posting_from: previous.postedFrom, posting_to: current.postedTo }
    const bundle = { ...fixture, manifest, market_jobs: [
      job('previous', previous.postedTo, ['python']), job('current', current.postedFrom, ['sql']),
    ] }
    const issue = digestIssues(bundle)[0]
    expect(issue).toMatchObject({ period: current, count: 1, analyzable: 1, previousAnalyzable: 1, comparable: true })
    expect(digestPresentation(manifest, issue)).toEqual({
      covered: true, previousCovered: true, comparable: true, smallSample: true,
    })
    expect(digestPresentation({ ...manifest, posting_from: current.postedFrom }, issue)).toMatchObject({
      covered: true, previousCovered: false, comparable: false,
    })
    expect(digestPresentation({ ...manifest, run_status: 'partial' }, issue)).toMatchObject({
      covered: false, previousCovered: false, comparable: false,
    })
    const empty = digest({ ...bundle, market_jobs: [] }, asOf)
    const missingDescriptions = digest({ ...bundle, market_jobs: [
      { ...bundle.market_jobs[1], description_analyzable: false, technical_skill_ids: [] },
    ] }, asOf)
    expect(empty).toMatchObject({ count: 0, analyzable: 0, comparable: false })
    expect(missingDescriptions).toMatchObject({ count: 1, analyzable: 0, comparable: false })
    expect(digestPresentation(manifest, missingDescriptions)).toMatchObject({ covered: true, smallSample: false })
  })
  it('preserves all French dictionary keys and interpolation variables', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort())
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(fr[key],key).not.toBe('')
      expect((fr[key].match(/\{\w+\}/g) ?? []).sort(),key).toEqual((en[key].match(/\{\w+\}/g) ?? []).sort())
    }
  })
})
