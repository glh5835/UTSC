import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { MarketJob, UtscBundle } from '../src/data/types'
import { EMPTY_FILTER } from '../src/features/market/criteria'
import { explicitRange, history, marketDay, recentMarketRange, skillPairs, viewFilter } from '../src/features/market/marketHistory'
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
    expect(recentMarketRange('2024-08-31').postedFrom).toBe('2024-02-29')
    expect(viewFilter(new URLSearchParams('role=data_analyst'), '2026-12-02')).toMatchObject({
      postedFrom: '2026-06-02', postedTo: '2026-12-02', useFirstSeenForUnknown: true,
    })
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
  it('keeps the complete monthly trend browsable when students clear the default range', () => {
    const params = explicitRange(new URLSearchParams(), EMPTY_FILTER)
    const filter = viewFilter(params, '2026-12-15')
    expect(filter.postedFrom).toBeNull()
    expect(filter.postedTo).toBeNull()
    const bundle = { ...fixture, market_jobs: [job('early', '2026-06-01', ['sql']), job('late', '2026-12-15', [])] }
    const series = history(bundle, filter)
    expect(series.months.map(m => m.stats.f)).toEqual([1, 0, 0, 0, 0, 0, 1])
    expect(series.total.f).toBe(2)
  })
  it('uses inclusive posting dates and keeps unanalysable jobs out of rate denominators', () => {
    const jobs = [job('previous', '2026-10-31', ['python']), job('start', '2026-11-01', ['sql']),
      { ...job('end', '2026-11-30', []), description_analyzable: false }, job('next', '2026-12-01', ['python'])]
    const filter = viewFilter(new URLSearchParams('from=2026-11-01&to=2026-11-30'), '2026-12-15')
    const series = history({ ...fixture, market_jobs: jobs }, filter)
    expect(series.months.map(m => m.month)).toEqual(['2026-11'])
    expect(series.total).toMatchObject({ f: 2, d: 1 })
    expect(series.total.technical[0]).toEqual({ skillId: 'sql', n: 1, rate: 1 })
  })
  it('preserves all French dictionary keys and interpolation variables', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort())
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(fr[key],key).not.toBe('')
      expect((fr[key].match(/\{\w+\}/g) ?? []).sort(),key).toEqual((en[key].match(/\{\w+\}/g) ?? []).sort())
    }
  })
})
