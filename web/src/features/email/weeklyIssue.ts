import { labelFor, ROLE_LABELS } from '../../data/labels'
import type { UtscBundle } from '../../data/types'
import { htmlLangFor, type Lang } from '../../i18n/lang'
import { EMPTY_FILTER, formalJobs, matchesPostedDate } from '../market/criteria'
import { serializeFilter } from '../market/filterParams'
import { marketDay } from '../market/marketHistory'
import { summarizeWeek } from '../overview/model'
import { weeklyStrings } from './weeklyStrings'

export function weeklyIssue(bundle: UtscBundle, synthetic: boolean, now = new Date()) {
  if (bundle.manifest.run_status === 'failed') return null

  const day = marketDay(bundle, synthetic, now)
  // A dated issue and its Market link can refer to a week older than the
  // default market view. Keep the actual week's postings available in that case.
  const jobs = formalJobs(bundle, { ...EMPTY_FILTER, postedTo: day })
  const week = summarizeWeek(bundle, jobs, day)
  const filter = { ...EMPTY_FILTER, postedFrom: week.from, postedTo: week.to }
  const sources = [...new Set(jobs.filter(job => matchesPostedDate(job, filter)).map(job => job.source))].sort()

  return { ...week, synthetic, sources, marketPath: '/market?' + serializeFilter(filter) }
}

type Fact = { label: string; value: string }
type LocalLink = { label: string; href: string }

export interface WeeklyDocument {
  lang: string
  title: string
  period: string
  notices: string[]
  summaryHeading: string
  metrics: Fact[]
  context: string[]
  sourceHeading: string
  metadata: Fact[]
  links: LocalLink[]
}

/** Exported links use only the app's HTTP(S) address and an explicit language. */
function pageLink(pageUrl: string, route: string, lang: Lang) {
  const url = new URL(pageUrl)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Weekly preview requires an HTTP(S) app address')
  }
  url.search = new URLSearchParams({ lang }).toString()
  url.hash = route
  return url.href
}

export function weeklyDocument(
  issue: NonNullable<ReturnType<typeof weeklyIssue>>,
  lang: Lang,
  pageUrl: string,
  optedOut: boolean,
): WeeklyDocument {
  const copy = weeklyStrings[lang]
  const language = htmlLangFor(lang)
  const formatDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' })
  const formatNumber = new Intl.NumberFormat(language)
  const formatList = new Intl.ListFormat(language)
  const date = (day: string) => formatDate.format(new Date(`${day}T00:00:00Z`))
  const metrics = issue.covered || issue.posted > 0 ? [
    { label: copy.postings, value: formatNumber.format(issue.posted) },
    { label: copy.internships, value: formatNumber.format(issue.internships) },
  ] : []
  const leaders = issue.leaders.map(id => labelFor(ROLE_LABELS, id, lang))
  const context = [
    ...(issue.lagging ? [copy.lastWeek] : []),
    ...(issue.covered ? [] : [copy.partial]),
    ...(issue.posted === 0 ? [issue.covered ? copy.empty : copy.missing] : []),
    ...(leaders.length ? [`${copy.leadingRoles} · ${formatList.format(leaders)}`] : []),
    copy.basis,
  ]
  const source = issue.synthetic ? copy.demoSnapshot : copy.validatedSnapshot
  return {
    lang: language,
    title: copy.title,
    period: issue.from === issue.to ? date(issue.from) : `${date(issue.from)} – ${date(issue.to)}`,
    notices: [copy.preview, ...(optedOut ? [copy.optedOut] : []), ...(issue.synthetic ? [copy.synthetic] : [])],
    summaryHeading: copy.highlights,
    metrics,
    context,
    sourceHeading: copy.sources,
    metadata: [
      { label: copy.version, value: issue.dataset_version },
      { label: copy.generated, value: new Date(issue.generated_at).toISOString().slice(0, 19).replace('T', ' ') },
      { label: copy.source, value: !issue.synthetic && issue.sources.length ? `${source} · ${formatList.format(issue.sources)}` : source },
    ],
    links: [
      { label: copy.openMarket, href: pageLink(pageUrl, issue.marketPath, lang) },
      { label: copy.preferences, href: pageLink(pageUrl, '/me/email', lang) },
    ],
  }
}
