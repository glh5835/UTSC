import type { MarketJob, UtscBundle } from '../../data/types'
import { ROLE_LABELS, CAREER_LEVEL_LABELS } from '../../data/labels'
import { EMPTY_FILTER, formalJobs } from '../market/criteria'
import { history, marketDay, skillPairs, viewFilter } from '../market/marketHistory'
import { computeMarketOverview } from '../market/stats'

export function display(value: string) {
  const names: Record<string,string> = { power_bi:'Power BI', sql:'SQL', python:'Python', excel:'Excel', tableau:'Tableau' }
  return Object.hasOwn(names, value.toLowerCase()) ? names[value.toLowerCase()]
    : value.includes('_') ? value.replaceAll('_',' ').replace(/\b\w/g, c => c.toUpperCase()) : value
}

export const skillsOf = (job: MarketJob) => job.description_analyzable
  ? [...new Set([...job.technical_skill_ids, ...job.soft_skill_ids])] : []

export function sourceLink(raw: string | null) {
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.') ||
      /(?:^|\.)(invalid|localhost|test|example|local|example\.(com|net|org))$|^\d+\./i.test(u.hostname)) return null
    return u.href
  } catch { return null }
}

export function monday(day: string) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0,10)
}

export function summarizeWeek(bundle: UtscBundle, jobs: MarketJob[], day: string) {
  const { posting_to } = bundle.manifest
  const currentStart = monday(day)
  const lagging = !!posting_to && posting_to < currentStart
  if (posting_to && lagging) {
    // Last Sunday covered by the package. Keep the market window unchanged.
    const cut = new Date(posting_to + 'T00:00:00Z')
    cut.setUTCDate(cut.getUTCDate() - cut.getUTCDay())
    day = cut.toISOString().slice(0,10)
  }
  const from = monday(day)
  const rows = jobs.filter(j => j.posted_date && j.posted_date >= from && j.posted_date <= day)
  const counts = new Map<string,number>()
  for (const job of rows) if (job.role_id) counts.set(job.role_id, 1 + (counts.get(job.role_id) ?? 0))
  const peak = Math.max(0, ...counts.values())
  const { dataset_version, generated_at, posting_from, run_status } = bundle.manifest
  return {
    dataset_version, generated_at, lagging, posting_to, from, to: day, basis: 'posted_date' as const,
    covered: run_status === 'complete' && !!posting_from && posting_from <= from && !!posting_to && posting_to >= day,
    posted: rows.length, internships: rows.filter(j => j.career_level === 'internship').length,
    leaders: [...counts].filter(([,n]) => n === peak).map(([id]) => id),
  }
}

const normalize = (s: string) => s.toLowerCase().replace(/[_\s-]+/g,' ').trim()
export function overview(bundle: UtscBundle, demo: boolean, now = new Date()) {
  if (bundle.manifest.run_status === 'failed') return null
  const day = marketDay(bundle,demo,now)
  const filter = viewFilter(new URLSearchParams(),day)
  const jobs = formalJobs(bundle,filter)
  const stats = computeMarketOverview(bundle,filter)
  const pairs = skillPairs(jobs)
  const months = history(bundle,filter).months.filter(m => m.stats.f > 0)
  const skills = new Map(bundle.skills.map(s => [s.skill_id,s]))
  const skillName = (id: string) => display(skills.get(id)?.label ?? id)
  const seen = new Set<string>()
  // A market observation is not evidence of a live opening. Never infer a closing date.
  const listings = jobs.filter(j => j.description_status !== 'unavailable' &&
    (demo || sourceLink(j.source_url)) && !/\[(closed|expired)\]|\((closed|expired)\)|position filled/i.test(j.job_title))
    .sort((a,b) => (b.posted_date ?? '').localeCompare(a.posted_date ?? '') || a.job_key.localeCompare(b.job_key))
    .filter(j => {
      const key = normalize([j.job_title,j.employer_name ?? j.job_key,j.market_area,j.posted_date].join(' '))
      const keys = [j.job_key, key, ...(j.source_url ? [j.source_url] : [])]
      if (keys.some(k => seen.has(k))) return false
      keys.forEach(k => seen.add(k))
      return true
    })
  const complete = listings.filter(j => j.employer_name && j.description_analyzable && skillsOf(j).length)
  const uniqueEmployers = new Map<string,MarketJob>()
  for (const j of complete) {
    const key = normalize(j.employer_name!)
    if (!uniqueEmployers.has(key)) uniqueEmployers.set(key,j)
    if (uniqueEmployers.size === 4) break
  }
  const featured = uniqueEmployers.size >= 3 ? [...uniqueEmployers.values()] : complete.slice(0,4)
  const search = new Map(listings.map(j => [j.job_key, normalize([
    j.job_title,j.employer_name,j.role_id,...Object.values(ROLE_LABELS[j.role_id!] ?? {}),
    ...Object.values(CAREER_LEVEL_LABELS[j.career_level] ?? {}),
    ...skillsOf(j).flatMap(id => [id,skillName(id),...(skills.get(id)?.aliases ?? [])])
  ].join(' '))]))
  const find = (term: string) => {
    const words = normalize(term).split(' ')
    return listings.filter(j => words.every(w => search.get(j.job_key)!.includes(w)))
  }
  // A lagging weekly card can refer to a week older than the default market window.
  const weekJobs = formalJobs(bundle,{...EMPTY_FILTER,postedTo:day})
  return { ...stats, filter, pairs, months, listings, featured: featured.length >= 3 ? featured : listings.slice(0,4),
    skillName, find, week: summarizeWeek(bundle,weekJobs,day) }
}
export type OverviewData = NonNullable<ReturnType<typeof overview>>
