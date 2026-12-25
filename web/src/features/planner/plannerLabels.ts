import type { Lang } from '../../i18n/lang'
import type { PlannerMessages } from './en'
import type { PlannerIssue } from './model'

export function plannerLabels(messages: PlannerMessages, lang: Lang) {
  const credits = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 })
  const t = (key: keyof PlannerMessages, values?: Record<string, string | number>) => Object.entries(values ?? {}).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), messages[key],
  )
  function issueText(issue: PlannerIssue) {
    if (issue.kind === 'term-credits') return t(issue.kind, { credits: credits.format(issue.credits), limit: credits.format(issue.limit) })
    if (issue.kind === 'prior-credits') return t(issue.kind, { course: issue.course, credits: credits.format(issue.credits), limit: credits.format(issue.limit) })
    if (issue.kind === 'requirement-set') return t(issue.kind, { course: issue.course, related: issue.text })
    if (issue.kind === 'manual') {
      const labels = issue.checks.map(check => t(check === 'program' ? 'programStatus' : check === 'calendar' ? 'otherConditions' : check))
      return t(issue.kind, { course: issue.course, checks: new Intl.ListFormat(lang).format(labels) })
    }
    const alternative = issue.kind === 'prerequisite' || issue.kind === 'prerequisite-order' || issue.kind === 'corequisite'
    return t(issue.kind, { course: issue.course, related: new Intl.ListFormat(lang, { type: alternative ? 'disjunction' : 'conjunction' }).format(issue.related) })
  }
  return { t, issueText, credits }
}
