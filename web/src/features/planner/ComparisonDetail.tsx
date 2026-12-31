import { useLayoutEffect, useRef, useState } from 'react'
import { Surface } from '../../components/Surface'
import { useLanguage } from '../../i18n/LanguageContext'
import { CourseSkills } from './CourseSkills'
import { COURSE_BY_ID, skillLabel } from './courseMap'
import { catalog, summarize, toolEvidence, type ComparisonColumn } from './comparisonModel'
import type { NamedPlan } from './planOptions'
import { BREADTH, type PlannerTerm } from './model'
import { plannerLabels } from './plannerLabels'
import messages from './planComparisonMessages'
import en from './en'
import zh from './zh'
import fr from './fr'

export interface Detail {
  id: string
  view: 'topics' | 'tools' | 'completed' | 'review' | 'course'
  course?: string
}

interface Props {
  plans: readonly NamedPlan[]
  columns: ComparisonColumn[]
  detail: Detail
  show: (detail: Detail | null) => void
  visibleTerms: Set<number>
  jumpToTerm: (key: number) => void
  termName: (term: PlannerTerm) => string
  credit: (codes: readonly string[]) => string
}

export function ComparisonDetail({ plans, columns, detail, show, visibleTerms, jumpToTerm, termName, credit }: Props) {
  const { lang } = useLanguage()
  const m = messages[lang]
  const p = { en, fr, zh }[lang]
  const { issueText } = plannerLabels(p, lang)
  const [filter, setFilter] = useState<'all' | 'shared' | 'only'>('all')
  const content = useRef<HTMLDivElement>(null)
  const origin = useRef<{ button: HTMLElement; scrollTop: number } | null>(null)
  const { view, id, course } = detail
  const inTable = columns.some(col => col.id === id)
  const options = plans.map(plan => columns.find(col => col.id === plan.id) ?? summarize(plan))
  const col = options.find(plan => plan.id === id)
  const nested = !!course && view !== 'course'

  const scrollArea = () => content.current?.closest<HTMLElement>(
    window.matchMedia('(max-height: 540px)').matches ? '.surface-frame' : '.surface-scroll',
  )
  useLayoutEffect(() => {
    const scroll = scrollArea()
    if (!scroll) return
    if (!course && origin.current) {
      origin.current.button.focus({ preventScroll: true })
      scroll.scrollTop = origin.current.scrollTop
      origin.current = null
    } else {
      scroll.scrollTop = 0
      if (course) content.current?.querySelector('h3')?.focus({ preventScroll: true })
    }
  }, [id, course, view])
  useLayoutEffect(() => { if (!col) show(null) }, [col, show])
  if (!col) return null

  const title = course ? course + ' · ' + credit([course])
    : view === 'completed' ? p.completed + ' (' + col.plan.completed.length + ')'
    : view === 'review' ? m.review + ' (' + col.issues.length + ')'
    : view === 'topics' ? m.topics + ' (' + col.topics.length + ')' : m.tools
  const label = (s: string) => skillLabel(s, lang)
  const courseButton = (code: string) => <button type="button" className="pc-source" key={code}
    aria-label={m.course + ' · ' + code} onClick={event => {
      origin.current = { button: event.currentTarget, scrollTop: scrollArea()?.scrollTop ?? 0 }
      show({ ...detail, course: code })
    }}>{code}<span aria-hidden="true">›</span></button>
  const switchPlan = (next: string) => show({ ...detail, id: next })
  const close = () => show(null)
  const toggle = () => show({ id, view: view === 'tools' ? 'topics' : 'tools' })
  const evidence = toolEvidence(col.codes)
  const topics = col.topics.filter(topic => {
    if (!inTable || filter === 'all') return true
    const n = columns.filter(other => other.sources.has(topic)).length
    return filter === 'only' ? n === 1 : n === columns.length
  })
  const mapping = course && COURSE_BY_ID.get(course)
  const entry = course ? catalog.get(course) : undefined
  const url = entry?.officialUrl
  const planSelector = plans.length <= 3 && plans.every(plan => plan.name.length <= 12)
    ? <div className="pc-toggle" role="group" aria-label={m.switchPlan}>
      {plans.map(plan => <button type="button" key={plan.id} aria-pressed={plan.id === id}
        onClick={() => switchPlan(plan.id)}>{plan.name}</button>)}
    </div>
    : <select className="pc-picker" value={id} aria-label={m.switchPlan} onChange={event => switchPlan(event.target.value)}>
      {plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
    </select>

  return <Surface kind="detail" className="pc-panel" title={title}
    subtitle={col.name + ' · ' + col.plan.startYear + '–' + (col.plan.startYear + col.plan.years)}
    tools={!course && planSelector} onDismiss={close}
    onBack={nested ? () => show({ id, view }) : undefined}
    footer={<div className="pc-actions">
      {!course && (view === 'topics' || view === 'tools') &&
        <button type="button" onClick={toggle}>{view === 'tools' ? m.viewTopics : m.viewTools}</button>}
      <button type="button" className="pc-done" onClick={close}>{m.done}</button>
    </div>}>
    <div ref={content} className="pc-detail">
      <span className="pc-sr" role="status">{col.name} · {title}</span>
      {course && <>
        <h3 tabIndex={-1}>{entry?.title ?? p.unknownTitle}</h3>
        {!!entry?.breadth?.length && <p>{p.breadth} · {entry.breadth.map(index => p[BREADTH[index]]).join(' / ')}</p>}
        {entry?.prerequisiteNote && <p>{entry.prerequisiteNote}</p>}
        {mapping && <CourseSkills course={mapping} />}
        {!entry && <p>{p.uncatalogued}</p>}
        {url && <a className="pc-link" href={url} target="_blank" rel="noopener noreferrer">{p.info} ↗</a>}
        <h3>{m.compare}</h3>
        {options.map(plan => {
          const term = plan.calendar.get(plan.scheduled.get(course) ?? -1)
          return <div className="pc-where" key={plan.id} data-highlight={id === plan.id}>
            <b>{plan.name}</b>
            <span>{term ? termName(term) : plan.plan.completed.includes(course) ? p.completed : m.notPlanned}</span>
          </div>
        })}
        {mapping && <p>{m.coverageNote}</p>}
      </>}
      {/* Keep the source list mounted so Back can restore the exact button and scroll position. */}
      <div hidden={!!course}>
        {view === 'topics' && <>
          {inTable && col.topics.length > 0 && <>
            <div role="group" aria-label={m.topics} className="pc-toggle">
              {(['all', 'only', 'shared'] as const).map(key => <button type="button" key={key}
                aria-pressed={filter === key} onClick={() => setFilter(key)}>{m[key]}</button>)}
            </div>
            <p>{m.scope}</p>
          </>}
          <h3>{m.source}</h3>
          {topics.map(topic => <div key={topic} className="pc-row">
            <b>{label(topic)}</b>
            <div className="pc-sources">{col.sources.get(topic)?.map(courseButton)}</div>
          </div>)}
          {!topics.length && <p role="status">{col.topics.length ? m.noMatch : m.noTags}</p>}
          <p>{m.coverageNote}</p>
        </>}
        {view === 'tools' && <>
          {(['calendar', 'reported', 'past'] as const).map(key => <section key={key}>
            <h3>{m[key]}</h3>
            {evidence[key].map(({ course: c, tools }) => {
              const [year, season] = c.term.split(' ')
              const term = season && lang !== 'zh' ? label(season) + ' ' + year : c.term
              const scope = key === 'calendar'
                ? (['CSCC24H3', 'STAC32H3', 'STAC33H3'].includes(c.id) ? label('校历举例') : '')
                : [label(c.scope), term].filter(Boolean).join(' · ')
              return <div className="pc-row" key={c.id}>
                <div className="pc-sources">{courseButton(c.id)}<small>{scope}</small></div>
                <div>{tools.map(label).join(lang === 'zh' ? '、' : ', ')}</div>
              </div>
            })}
            {!evidence[key].length && <p>{m.noTools}</p>}
          </section>)}
          <p>{m.coverageNote}</p>
        </>}
        {view === 'completed' && <>
          <h3>{col.plan.completed.length ? credit(col.plan.completed) : p.noneCompleted}</h3>
          {col.plan.completed.map(code => <div className="pc-row" key={code}>
            <div className="pc-sources">{courseButton(code)}<small>{credit([code])}</small></div>
            <div>{catalog.get(code)?.title ?? p.unknownTitle}</div>
          </div>)}
        </>}
        {view === 'review' && <>
          <p className="pc-advice">{col.issues.length ? m.checksNote : p.noIssues}</p>
          {(['rules', 'manual'] as const).map(group => {
            const issues = col.issues.filter(issue => (issue.kind === 'manual') === (group === 'manual'))
            return issues.length > 0 && <section key={group}>
              <h3>{m[group]} ({issues.length})</h3>
              {issues.map((issue, index) => {
                const [key, term] = [...col.calendar].find(([, value]) => value.id === issue.term)!
                return <div className="pc-row" key={index}>
                  <b>{termName(term)}</b>
                  <div>{issueText(issue)}</div>
                  <div className="pc-sources">
                    {'course' in issue && courseButton(issue.course)}
                    {inTable && visibleTerms.has(key) && <button type="button" onClick={() => jumpToTerm(key)}>{m.jump}</button>}
                  </div>
                </div>
              })}
            </section>
          })}
          <p>{p.ruleScope}</p>
        </>}
      </div>
    </div>
  </Surface>
}
