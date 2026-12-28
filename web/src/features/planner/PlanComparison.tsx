import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import { useResultMotion } from '../../components/useResultMotion'
import { usePageTitle } from '../../usePageTitle'
import { totalCredits, type PlannerTerm } from './model'
import { plannerLabels } from './plannerLabels'
import { catalog, compareSchedules, comparisonSlots, replaceSlot, summarize, type Placement } from './comparisonModel'
import { ComparisonDetail, type Detail } from './ComparisonDetail'
import type { NamedPlan } from './planOptions'
import en from './en'
import zh from './zh'
import fr from './fr'
import messages from './planComparisonMessages'
import './planComparison.css'

interface Props {
  plans: readonly NamedPlan[]
  activeId: string
  onEdit: (id: string) => void
  preferences?: ComparePreferences
  remember?: (prefs: ComparePreferences) => void
}

export interface ComparePreferences { ids: string[]; different: boolean; count?: 2 | 3 }

export function PlanComparison({ plans, activeId, onEdit, preferences, remember }: Props) {
  const { lang } = useLanguage()
  const m = messages[lang]
  const p = { en, fr, zh }[lang]
  usePageTitle(m.title)
  const heading = useRef<HTMLHeadingElement>(null)
  const page = useRef<HTMLElement>(null)
  const [wide, setWide] = useState(false)
  const [count, setCount] = useState(preferences?.count)
  const [selection, setSelection] = useState(() => comparisonSlots(plans.map(v => v.id), activeId, preferences?.ids))
  const [different, setDifferent] = useState(preferences?.different ?? false)
  const [detail, show] = useState<Detail | null>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  useLayoutEffect(() => {
    const node = page.current!
    const measure = () => setWide(node.clientWidth >= 54 * parseFloat(getComputedStyle(document.documentElement).fontSize))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const slots = comparisonSlots(plans.map(v => v.id), selection[0], selection)
  const selected = slots.slice(0, count ?? (wide ? 3 : 2))
  const results = useResultMotion<HTMLTableSectionElement>(JSON.stringify([selected, different]))
  const columns = selected.map(id => summarize(plans.find(v => v.id === id)!))
  const { rows, categories, counts } = compareSchedules(columns)
  const visible = (code: string) => !different || categories.get(code) !== 'same'
  const shown = rows.filter(row => row.cells.some(codes => codes?.some(visible)))
  const { credits, t } = plannerLabels(p, lang)
  const credit = (codes: readonly string[]) => {
    const total = totalCredits(codes, catalog)
    return t(total === 1 ? 'creditOne' : 'credit', { credits: credits.format(total) })
  }
  const termName = (term: PlannerTerm) => lang === 'zh'
    ? `${term.calendarYear} 年${p[term.season]}` : `${p[term.season]} ${term.calendarYear}`
  const legend: Placement[] = columns.length === 3 ? ['same', 'unique', 'moved', 'some'] : ['same', 'unique', 'moved']
  function edit(id: string) {
    remember?.({ ids: slots, different, count })
    onEdit(id)
  }
  function jumpToTerm(key: number) {
    show(null)
    requestAnimationFrame(() => {
      const target = page.current?.querySelector<HTMLElement>(`[data-term="${key}"] th`)
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'center', inline: 'nearest' })
    })
  }
  const summary = [
    { key: 'completed', label: p.completed },
    { key: 'review', label: m.review },
    { key: 'topics', label: m.coverage },
  ] as const

  return <section className="pc-page" ref={page}>
    <div className="pc-head">
      <h1 ref={heading} tabIndex={-1}>{m.title}</h1>
      <button type="button" onClick={() => edit(activeId)}>‹ {m.back}</button>
    </div>
    {columns.length < 2 ? <p role="status">{m.minimum}</p> : <>
      <div className="pc-key">
        {plans.length > 2 && <div className="pc-size" role="group" aria-label={m.choose}>
          {([2, 3] as const).map(n => <button type="button" key={n} aria-pressed={columns.length === n}
            onClick={() => setCount(n)}>{n === 2 ? m.pair : m.trio}</button>)}
        </div>}
        <div role="status">{legend.map(kind => <span key={kind} data-kind={kind}>{m[kind]} <b>{counts[kind]}</b></span>)}</div>
        <label><input type="checkbox" checked={different} onChange={event => setDifferent(event.target.checked)} />{m.different}</label>
      </div>
      <p className="pc-help">{m.guide} {!wide && columns.length === 3 && m.scroll}</p>
      <div className="pc-scroll" data-columns={columns.length} tabIndex={!wide && columns.length === 3 ? 0 : undefined}
        role="region" aria-label={m.compare}>
        <table aria-label={m.title}>
          <thead><tr>
            <th scope="col">{m.overview}</th>
            {columns.map((col, i) => <th scope="col" key={i} data-highlight={detail?.id === col.id}>
              <div className="pc-column">
                {plans.length > columns.length ? <label className="pc-select">
                  <strong aria-hidden="true">{col.name}</strong>
                  <select value={col.id} aria-label={m.change.replace('{n}', String(i + 1))} onChange={event => setSelection(replaceSlot(slots, i, event.target.value))}>
                    {plans.map(plan => <option key={plan.id} value={plan.id}
                      disabled={col.id !== plan.id && selected.includes(plan.id)}>{plan.name}</option>)}
                  </select>
                </label> : <strong>{col.name}</strong>}
                <button type="button" aria-label={m.edit + ' ' + col.name} title={m.edit} onClick={() => edit(col.id)}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                    <path d="m15 5 4 4M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1z"/>
                  </svg><span>{m.edit}</span>
                </button>
              </div>
              <span>{col.id === activeId && <b>{m.current} · </b>}{col.plan.program !== 'custom' && p[col.plan.program] + ' · '}
                <span className="pc-year">{col.plan.startYear}–{col.plan.startYear + col.plan.years}</span></span>
            </th>)}
          </tr></thead>
          <tbody>
            <tr><th scope="row">{m.scheduled}</th>
              {columns.map(col => <td key={col.id}><strong>{col.codes.length}</strong> <span className="pc-credit">{credit(col.codes)}</span></td>)}
            </tr>
            <tr><th scope="row">{p.breadth}</th>
              {columns.map(col => <td key={col.id}>{t('breadthCount', col.breadth)}</td>)}
            </tr>
            {summary.map(({ key, label }) => <tr key={key}>
              <th scope="row">{label}</th>
              {columns.map(col => {
                const n = key === 'completed' ? col.plan.completed.length : key === 'review' ? col.issues.length : col.topics.length
                const toolsOnly = key === 'topics' && !n && (col.tools.length > 0 || col.reported.length > 0)
                const unit = key === 'topics' ? m.topics : label
                const extra = key === 'completed' ? credit(col.plan.completed) : ''
                return <td key={col.id}>
                  {n || toolsOnly ? <button type="button" className="pc-summary" data-view={key} aria-haspopup="dialog"
                    aria-label={[col.name, toolsOnly ? m.viewTools : unit + ' ' + n, extra].filter(Boolean).join(' · ')}
                    onClick={() => show({ id: col.id, view: toolsOnly ? 'tools' : key })}>
                    <span>{toolsOnly ? m.viewTools : key === 'topics' ? m.topics + ' (' + n + ')' : n}
                      {extra && <>{lang === 'zh' && ' 门'}<span className="pc-credit"> · {extra}</span></>}</span>
                    <span aria-hidden="true">›</span>
                  </button> : <small>{key === 'topics' ? m.noTags : <>{0}<span className="pc-sr"> {key === 'review' ? p.noIssues : p.noneCompleted}</span></>}</small>}
                </td>
              })}
            </tr>)}
          </tbody>
          <tbody ref={results} className="pc-terms">
            {shown.map(({ key, term, cells }) => <tr key={key} data-term={key}>
              <th scope="row" tabIndex={-1}>{termName(term)}</th>
              {cells.map((cell, i) => <td key={columns[i].id}>
                <b className="pc-slot-name" aria-hidden="true">{columns[i].name}</b>
                {!cell ? <small>{m.outside}</small> : !cell.some(visible) ? '—' :
                  <div className="pc-courses">{cell.filter(visible).sort().map(code => {
                    const kind = categories.get(code)!
                    return <button type="button" key={code} data-kind={kind} title={catalog.get(code)?.title}
                      aria-haspopup="dialog" aria-label={[code, columns[i].name, termName(term), m[kind]].join(' · ')}
                      onClick={() => show({ id: columns[i].id, view: 'course', course: code })}>{code}</button>
                  })}
                  {!different && <small>{credit(cell)}</small>}
                  </div>}
              </td>)}
            </tr>)}
            {!shown.length && <tr><td colSpan={columns.length + 1} role="status">{categories.size ? m.identical : m.empty}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="pc-note">{m.coverageNote} {p.ruleScope}</p>
      {detail && <ComparisonDetail detail={detail} show={show} plans={plans} columns={columns}
        visibleTerms={new Set(shown.map(row => row.key))} jumpToTerm={jumpToTerm} termName={termName} credit={credit} />}
    </>}
  </section>
}
