import { displayDate } from '../../i18n/displayDate'
import { labelFor, ROLE_LABELS } from '../../data/labels'
import type { UtscBundle } from '../../data/types'
import { htmlLangFor, type Lang } from '../../i18n/lang'
import { EMPTY_FILTER, formalJobs, matchesPostedDate } from '../market/criteria'
import { serializeFilter } from '../market/filterParams'
import { marketDay } from '../market/marketHistory'
import { monday, summarizeWeek } from '../overview/model'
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

/** Send-only week. No preview fallback. Caller must validate the approved release and bytes. */
export function completedWeeklyIssue(bundle: UtscBundle, synthetic: boolean, now = new Date()) {
  const m = bundle.manifest
  if (synthetic || m.run_status !== 'complete' || !Number.isFinite(now.getTime())) return null
  const cutoff = new Date(monday(marketDay(bundle, false, now)) + 'T00:00:00Z')
  cutoff.setUTCDate(cutoff.getUTCDate() - 1)
  const to = cutoff.toISOString().slice(0, 10)
  const from = monday(to)
  const validDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s + 'T00:00:00Z').toISOString().slice(0,10) === s
  if (!validDay(m.posting_from) || !validDay(m.posting_to) || m.posting_from > from || m.posting_to < to) return null
  const filter = { ...EMPTY_FILTER, postedFrom: from, postedTo: to }
  const seen = new Set<string>()
  const jobs = formalJobs(bundle, filter).filter(job => {
    if (seen.has(job.job_key)) return false
    seen.add(job.job_key)
    return true
  })
  const week = summarizeWeek(bundle, jobs, to)
  if (!week.covered || week.lagging || week.from !== from || week.to !== to) return null
  return { ...week, covered: true as const, synthetic: false as const, completed: true as const,
    sources: [...new Set(jobs.map(job => job.source))].sort(),
    marketPath: '/market?' + serializeFilter(filter) }
}

export type WeeklySendMode = {
  mode: 'send'
  approvedSiteOrigin: string
  approvedUnsubscribeOrigin: string
  unsubscribeUrl: string
  senderIdentity: string
  contactAddress: string
}

function httpsOrigin(raw: string) {
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' ||
    url.search || url.hash || url.hostname === 'localhost' || url.hostname.endsWith('.localhost') ||
    !url.hostname.includes('.') || /^[0-9.]+$/.test(url.hostname)) throw new Error('Invalid approved HTTPS origin')
  return url.origin
}

const deliveryCopy = {
  en: { notice: 'You received this weekly issue because you explicitly subscribed.',
    latest: 'The Market link shows current data filtered to these dates; later updates may differ from this issued snapshot.',
    unsubscribe: 'Unsubscribe from weekly emails', version: 'Snapshot version', sender: 'Sender', contact: 'Contact / mailing address' },
  zh: { notice: '你收到本期周报是因为你明确订阅了每周邮件。',
    latest: '市场入口按本期日期筛选当前数据；之后的数据更新可能与本期快照不同。',
    unsubscribe: '退订每周邮件', version: '快照版本', sender: '发件主体', contact: '联系方式 / 邮寄地址' },
  fr: { notice: 'Vous recevez ce numéro hebdomadaire car vous vous êtes explicitement abonné.',
    latest: 'Le lien Marché filtre les données actuelles pour ces dates ; les mises à jour peuvent différer de cet instantané.',
    unsubscribe: 'Se désabonner de l’infolettre', version: 'Version de l’instantané', sender: 'Expéditeur', contact: 'Coordonnées / adresse postale' },
} as const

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
  issue: NonNullable<ReturnType<typeof weeklyIssue>> & { completed?: true },
  lang: Lang,
  pageUrl: string,
  optedOut: boolean,
  mode?: WeeklySendMode,
): WeeklyDocument {
  const delivery = deliveryCopy[lang]
  if (mode) {
    const site = httpsOrigin(mode.approvedSiteOrigin)
    const approvedUnsubscribe = httpsOrigin(mode.approvedUnsubscribeOrigin)
    const unsubscribe = new URL(mode.unsubscribeUrl)
    if (mode.mode !== 'send' || !issue.completed || !issue.covered || issue.synthetic || issue.lagging || optedOut ||
      new URL(pageUrl).origin !== site || new URL(pageUrl).username || new URL(pageUrl).password ||
      unsubscribe.origin !== approvedUnsubscribe || unsubscribe.username || unsubscribe.password || unsubscribe.hash ||
      unsubscribe.pathname === '/' || !mode.senderIdentity.trim() || !mode.contactAddress.trim()) {
      throw new Error('Invalid weekly send document')
    }
    pageUrl = site
  }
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
    ...(mode ? [delivery.latest] : []),
  ]
  const source = issue.synthetic ? copy.demoSnapshot : copy.validatedSnapshot
  return {
    lang: language,
    title: copy.title,
    period: issue.from === issue.to ? date(issue.from) : `${date(issue.from)} – ${date(issue.to)}`,
    notices: mode ? [delivery.notice] : [copy.preview, ...(optedOut ? [copy.optedOut] : []), ...(issue.synthetic ? [copy.synthetic] : [])],
    summaryHeading: copy.highlights,
    metrics,
    context,
    sourceHeading: copy.sources,
    metadata: [
      { label: copy.generated, value: displayDate(issue.generated_at, lang, 'utc') },
      { label: copy.source, value: !issue.synthetic && issue.sources.length ? `${source} · ${formatList.format(issue.sources)}` : source },
      ...(mode ? [
        { label: delivery.version, value: issue.dataset_version },
        { label: delivery.sender, value: mode.senderIdentity },
        { label: delivery.contact, value: mode.contactAddress },
      ] : []),
    ],
    links: [
      { label: copy.openMarket, href: pageLink(pageUrl, issue.marketPath, lang) },
      { label: copy.preferences, href: pageLink(pageUrl, '/me/email', lang) },
      ...(mode ? [{ label: delivery.unsubscribe, href: mode.unsubscribeUrl }] : []),
    ],
  }
}
