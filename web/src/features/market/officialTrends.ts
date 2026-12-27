import data from '../../data/official_market.json'

export type Region = 'Canada' | 'Ontario'

export type Major =
  | 'all'
  | 'computer_science'
  | 'statistics'
  | 'mathematics'

export const occupations = data.occupations
export const sources = data.sources
export const retrievedOn = data.retrieved_on
export const trendDisplayFrom = data.trend_display_from

export function getOccupations(major: Major) {
  return occupations.filter(occupation =>
    major === 'all' ||
    occupation.direct_majors.includes(major) ||
    (occupation.related_majors as string[]).includes(major)
  )
}

export function getOccupation(noc: string) {
  return occupations.find(
    occupation => occupation.noc_2021 === noc
  )
}

export function getMarketData(noc: string, region: Region) {
  return data.vacancies.find(
    row => row.noc_2021 === noc && row.region === region
  )
}

export function getTorontoData(noc: string) {
  return data.toronto.find(
    row => row.noc_2021 === noc
  )
}

export function isLowQuality(quality: string) {
  return quality === 'D' || quality === 'E'
}

export function getQuarterlyTrend(noc: string, region: Region) {
  const row = getMarketData(noc, region)

  return (row?.quarters ?? [])
    .filter(q => q.quarter >= trendDisplayFrom)
    .sort((a, b) => a.quarter.localeCompare(b.quarter))
    .map(q => ({
      quarter: q.quarter,
      vacancies: q.quality === 'F' ? null : q.vacancies,
      quality: q.quality,
      lowQuality: isLowQuality(q.quality),
    }))
}
// Convert a quarter into a consecutive numerical index.
function quarterIndex(quarter: string) {
  const [year, q] = quarter.split('-Q')
  return Number(year) * 4 + Number(q) - 1
}

// Calculate an average without rounding intermediate results.
function average(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0)
    / values.length
}

// Compare the latest four quarters with the previous four.
export function getTrendSummary(
  noc: string,
  region: Region
) {
  const row = getMarketData(noc, region)
  const quarters = getQuarterlyTrend(noc, region)
  const latest = quarters.at(-1)
  const lastEight = quarters.slice(-8)

  const consecutive = lastEight.every(
    (q, i) =>
      i === 0 ||
      quarterIndex(q.quarter) ===
        quarterIndex(lastEight[i - 1].quarter) + 1
  )

  const complete =
    lastEight.length === 8 &&
    consecutive &&
    lastEight.every(q => q.vacancies !== null)

  const lowQuality = lastEight.some(q => q.lowQuality)

  const base = {
    latestQuarter: latest?.quarter ?? null,
    latestVacancies: latest?.vacancies ?? null,
    lowQuality,
  }

  if (!row || !complete) {
    return {
      ...base,
      comparable: false,
      recentAverage: null,
      previousAverage: null,
      changePercent: null,
      reason: 'insufficient_data' as const,
    }
  }

  const previous = lastEight.slice(0, 4)
    .map(q => q.vacancies!)

  const recent = lastEight.slice(4)
    .map(q => q.vacancies!)

  const previousAverage = average(previous)
  const recentAverage = average(recent)

  if (row.change_percent == null || previousAverage === 0) {
    return {
      ...base,
      comparable: false,
      recentAverage,
      previousAverage,
      changePercent: null,
      reason: 'not_comparable' as const,
    }
  }

  const changePercent =
    ((recentAverage - previousAverage) /
      previousAverage) * 100

  return {
    ...base,
    comparable: true,
    recentAverage,
    previousAverage,
    changePercent,
    reason: null,
  }
}
