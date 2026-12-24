import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { UtscBundle } from '../src/data/types'
import { overview, display, monday, sourceLink, summarizeWeek } from '../src/features/overview/model'
import { computeMarketOverview } from '../src/features/market/stats'
import { skillPairs } from '../src/features/market/marketHistory'
import { CANONICAL_ROLE_IDS, formalJobs } from '../src/features/market/criteria'

function fixture(): UtscBundle {
  return JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json',import.meta.url),'utf8'))
}
describe('Overview projection', () => {
  it('uses the shared market window, denominators and pair ranking', () => {
    const b = fixture(), data = overview(b,true)!
    expect(data.stats).toEqual(computeMarketOverview(b,data.filter).stats)
    expect(data.pairs).toEqual(skillPairs(formalJobs(b,data.filter)))
    expect(data.roleDistribution.map(({ roleId }) => roleId)).toEqual([...CANONICAL_ROLE_IDS])
    expect(data.stats.f).toBe(20)
    expect(data.stats.d).toBe(16)
  })
  it('does not count first discoveries as postings', () => {
    const b = fixture(), job = b.market_jobs[0]
    expect(summarizeWeek(b,[{...job,first_seen_at:'2026-10-27T00:00:00Z'}],'2026-10-27').posted).toBe(0)
    expect(overview(b,true)!.week).toMatchObject({posted:1,internships:1,from:'2026-10-26'})
    expect(monday('2027-01-03')).toBe('2026-12-28')
  })
  it('marks an uncovered week and shows a dated prior period without inventing a change', () => {
    const b = fixture()
    b.manifest.posting_to = '2026-10-19'
    const w = summarizeWeek(b,b.market_jobs,'2026-10-27')
    expect(w).toMatchObject({lagging:true,from:'2026-10-12',to:'2026-10-18'})
    expect(w).not.toHaveProperty('growth')
  })
  it('handles partial, failed and empty packages', () => {
    const b = fixture()
    b.market_jobs = []
    b.manifest.run_status = 'partial'
    const data = overview(b,true)!
    expect(data.week.covered).toBe(false)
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
    expect(data.listings.every(j=>j.description_status!=='unavailable' && j.role_classification_status==='classified' && j.posted_date! <= data.week.to)).toBe(true)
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
