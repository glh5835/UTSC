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
  return quality === 'E'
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
// Build a shared quarterly timeline for selected occupations.
export function getComparisonTrends(
  nocCodes: string[],
  region: Region
) {
  const selected = [...new Set(nocCodes)]

  const series = selected.map(noc => ({
    noc,
    occupation: getOccupation(noc),
    quarters: getQuarterlyTrend(noc, region),
    summary: getTrendSummary(noc, region),
  }))

  const availableQuarters = series.flatMap(
    item => item.quarters.map(q => q.quarter)
  )

  const latest = availableQuarters.sort().at(-1)
  const quarters: string[] = []

  if (latest) {
    for (
      let i = quarterIndex(trendDisplayFrom);
      i <= quarterIndex(latest);
      i++
    ) {
      quarters.push(
        `${Math.floor(i / 4)}-Q${i % 4 + 1}`
      )
    }
  }

  return {
    quarters,
    series: series.map(item => {
      const points = new Map(
        item.quarters.map(q => [q.quarter, q])
      )

      const baseline = points.get(trendDisplayFrom)

      const baselineValue =
        baseline &&
        baseline.vacancies !== null &&
        baseline.vacancies > 0
          ? baseline.vacancies
          : null

      const baselineLowQuality = baseline?.lowQuality ?? false

      return {
        ...item,
        baselineValue,
        baselineLowQuality,
        points: quarters.map(quarter => {
          const point = points.get(quarter)
          const vacancies = point?.vacancies ?? null

          return {
            quarter,
            vacancies,
            relativeGrowth:
              baselineValue !== null &&
              vacancies !== null
                ? ((vacancies - baselineValue) /
                    baselineValue) * 100
                : null,
            quality: point?.quality ?? null,
            lowQuality: point?.lowQuality ?? false,
          }
        }),
      }
    }),
  }
}

// Generate highlights for the selected occupations.
export function getTrendHighlights(
  nocCodes: string[],
  region: Region
) {
  const rows = [...new Set(nocCodes)].map(noc => ({
    noc,
    occupation: getOccupation(noc),
    summary: getTrendSummary(noc, region),
    toronto: getTorontoData(noc),
  }))

  const comparable = rows.filter(
    row => row.summary.comparable
  )

  const mostVacancies = [...comparable]
    .filter(row => row.summary.recentAverage !== null)
    .sort(
      (a, b) =>
        b.summary.recentAverage! -
        a.summary.recentAverage!
    )[0] ?? null

  const fastestGrowth = [...comparable]
    .filter(row => row.summary.changePercent !== null)
    .sort(
      (a, b) =>
        b.summary.changePercent! -
        a.summary.changePercent!
    )[0] ?? null

  const highestMedianWage = [...rows]
    .filter(row => row.toronto?.hourly_wage_median != null)
    .sort(
      (a, b) =>
        b.toronto!.hourly_wage_median! -
        a.toronto!.hourly_wage_median!
    )[0] ?? null

  return {
    mostVacancies,
    fastestGrowth,
    highestMedianWage,
  }
}

/** More lines than this are hard to tell apart, by position and by colour. */
export const maxLines = 5

/** Colour slot of each occupation on the chart. An occupation keeps its slot while it stays selected. */
export type LineSlots = Record<string, number>

export function hasVacancyData(noc: string, region: Region) {
  return getQuarterlyTrend(noc, region).some(q => q.vacancies !== null)
}

/** The published four-quarter average, unless one of those quarters is unavailable. */
export function getRecentAverage(noc: string, region: Region) {
  const recent = getQuarterlyTrend(noc, region).slice(-4)
  return recent.length === 4 && recent.every(q => q.vacancies !== null)
    ? getMarketData(noc, region)?.vacancies_last_4_quarters ?? null
    : null
}

/** Occupations of a program, the most vacancies first and those without a figure last. */
export function rankOccupations(major: Major, region: Region) {
  return getOccupations(major)
    .map(occupation => ({ occupation, average: getRecentAverage(occupation.noc_2021, region) }))
    .sort((a, b) => (b.average ?? -1) - (a.average ?? -1))
    .map(row => row.occupation)
}

export function defaultLines(major: Major, region: Region): LineSlots {
  return Object.fromEntries(rankOccupations(major, region)
    .filter(occupation => hasVacancyData(occupation.noc_2021, region))
    .slice(0, maxLines)
    .map((occupation, slot) => [occupation.noc_2021, slot]))
}

/** Adds an occupation in the first free colour or takes it off. A full chart stays as it is. */
export function toggleLine(lines: LineSlots, noc: string): LineSlots {
  if (noc in lines) return Object.fromEntries(Object.entries(lines).filter(([id]) => id !== noc))
  const used = Object.values(lines)
  const slot = Array.from({ length: maxLines }, (_, i) => i).find(i => !used.includes(i))
  return slot === undefined ? lines : { ...lines, [noc]: slot }
}
