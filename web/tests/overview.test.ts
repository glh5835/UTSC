import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { UtscBundle } from '../src/data/types'
import { overview, display, sourceLink } from '../src/features/overview/model'
import { computeMarketOverview } from '../src/features/market/stats'
import { skillPairs } from '../src/features/market/marketHistory'
import { CANONICAL_ROLE_IDS, formalJobs, matchesPostedDate } from '../src/features/market/criteria'

function fixture(): UtscBundle {
  return JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json',import.meta.url),'utf8'))
}
describe('Overview projection', () => {
  it('uses the shared market window, denominators and pair ranking', () => {
    const b = fixture(), data = overview(b,true)!
    expect(data.stats).toEqual(computeMarketOverview(b,data.filter).stats)
    expect(data.pairs).toEqual(skillPairs(formalJobs(b,data.filter)))
    expect(data.roleDistribution.map(({ roleId }) => roleId)).toEqual([...CANONICAL_ROLE_IDS])
    expect(data.stats.f).toBe(21)
    expect(data.stats.d).toBe(17)
  })
  it('uses collection day only when the publication date is unknown', () => {
    const b = fixture(), job = b.market_jobs[0]
    const known = { ...job, posted_date: '2026-04-26', first_seen_at: '2026-10-27T00:00:00Z' }
    const unknown = { ...known, job_key: 'unknown', posted_date: null, posted_at: null, posted_precision: 'unknown' } as const
    b.market_jobs = [known, unknown]
    const data = overview(b, true)!
    expect(data.stats.f).toBe(1)
    expect(data.listings).toEqual([unknown])
    expect(data.months).toEqual([])
  })
  it('uses the market window even when the source does not cover the latest week', () => {
    const b = fixture()
    b.manifest.posting_to = '2026-10-19'
    const data = overview(b, true)!
    expect(data.filter).toMatchObject({ postedFrom: '2026-04-27', postedTo: '2026-10-27' })
    expect(data).not.toHaveProperty('week')
  })
  it('handles partial, failed and empty packages', () => {
    const b = fixture()
    b.market_jobs = []
    b.manifest.run_status = 'partial'
    const data = overview(b,true)!
    expect(data.stats.f).toBe(0)
    expect(data.stats.technical.every(row=>row.rate===null)).toBe(true)
    expect(data.featured).toHaveLength(0)
    b.manifest.run_status = 'failed'
    expect(overview(b,true)).toBeNull()
  })
  it('filters pending, unavailable, out-of-period and duplicate listings', () => {
    const b = fixture(), job = b.market_jobs[0]
    b.market_jobs.push({...job,job_key:'duplicate'})
    const data = overview(b,true)!
    expect(data.listings.filter(j=>j.source_url===job.source_url)).toHaveLength(1)
    expect(data.listings.every(j=>j.description_status!=='unavailable' && j.role_classification_status==='classified' && matchesPostedDate(j,data.filter))).toBe(true)
    expect(data.featured.length).toBeGreaterThanOrEqual(3)
    expect(data.find('Analyst (auto-tag pending)')).toHaveLength(0)
  })
  it('matches company, skill, localized role and title', () => {
    const data = overview(fixture(),true)!
    for (const term of ['Example Marketplace','EXCEL','产品分析师','Product Ops','product_analyst']) {
      expect(data.find(term).map(j=>j.job_key)).toContain('demo-pa-02')
    }
    expect(data.find('no such company')).toHaveLength(0)
  })
  it('keeps display labels separate from canonical IDs', () => {
    expect(['power_bi','machine_learning','data_analyst'].map(display)).toEqual(['Power BI','Machine Learning','Data Analyst'])
  })
  it('never links to demo hosts or executable schemes', () => {
    for (const url of [null,'https://demo.invalid/job','javascript:alert(1)','http://localhost','https://user@example.org/']) expect(sourceLink(url)).toBeNull()
    expect(sourceLink('https://careers.utoronto.ca/jobs')).toBe('https://careers.utoronto.ca/jobs')
  })
})
