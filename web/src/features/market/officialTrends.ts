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
