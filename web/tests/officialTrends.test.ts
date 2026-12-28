import { describe, expect, it } from 'vitest'
import {
  getTrendSummary,
  getQuarterlyTrend,
  getOccupations,
  isLowQuality,
} from '../src/features/market/officialTrends'

describe('Official market trends', () => {
  it('calculates growth for Canadian data scientists', () => {
    const result = getTrendSummary('21211', 'Canada')

    expect(result.comparable).toBe(true)
    expect(result.previousAverage).toBe(1202.5)
    expect(result.recentAverage).toBe(1502.5)
    expect(result.changePercent).toBeCloseTo(24.948, 2)
  })

  it('calculates decline for Canadian database analysts', () => {
    const result = getTrendSummary('21223', 'Canada')

    expect(result.comparable).toBe(true)
    expect(result.changePercent).toBeLessThan(0)
    expect(Math.round(result.changePercent!)).toBe(-12)
  })

  it('does not compare incomplete Ontario web developer data', () => {
    const result = getTrendSummary('21234', 'Ontario')

    expect(result.comparable).toBe(false)
    expect(result.changePercent).toBeNull()
  })

  it('handles occupations without historical data', () => {
    const result = getTrendSummary('41220', 'Canada')

    expect(result.comparable).toBe(false)
    expect(result.latestVacancies).toBeNull()
    expect(result.changePercent).toBeNull()
  })

  it('identifies low-quality observations', () => {
    expect(isLowQuality('D')).toBe(false)
    expect(isLowQuality('E')).toBe(true)
    expect(isLowQuality('A')).toBe(false)
    expect(isLowQuality('B')).toBe(false)
    expect(isLowQuality('C')).toBe(false)
  })

  it('preserves missing observations as null', () => {
    const quarters = getQuarterlyTrend('21234', 'Ontario')
    const missing = quarters.find(q => q.quarter === '2024-Q4')

    expect(missing?.vacancies).toBeNull()
  })

  it('starts historical trends in 2024 Q1', () => {
    const quarters = getQuarterlyTrend('21211', 'Canada')

    expect(quarters[0].quarter).toBe('2024-Q1')
  })

  it('filters occupations by statistics background', () => {
    const results = getOccupations('statistics')
    const codes = results.map(o => o.noc_2021)

    expect(codes).toContain('21211')
    expect(codes).toContain('21210')
    expect(codes).not.toContain('21234')
  })
})
