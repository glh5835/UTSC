import { useLayoutEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react'
import type { Course, Skill } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import en, { type PlannerMessages } from './en'
import fr from './fr'
import zh from './zh'
import {
  PROGRAMS, applyProgram, buildPlannerCatalog, completedCourseCodes, courseCredits, evaluatePlan, importCompletedCourses,
  BREADTH, BREADTH_CREDITS, breadthProgress, placeCourse, planTerms, removeCourse, totalCredits,
  type PlannerCourse, type PlannerIssue, type PlannerProgram, type PlannerRuleSet, type PlannerState, type PlannerTerm,
} from './model'
import { CALENDAR_COURSES } from './calendarCourses'
import { CALENDAR_LINK, DEGREE_EXPLORER_LINK, SAMPLE_PROGRAMS, PLANNER_RULES, TIMETABLE_LINK } from './sampleData'
import './planner.css'

interface PlannerPageProps {
  state: PlannerState
  onChange: (state: PlannerState) => void
  courses?: readonly Course[]
  skills?: readonly Skill[]
  catalogIsSample?: boolean
  completedCourseIds?: readonly string[]
  saveControl?: ReactNode
  rules?: PlannerRuleSet
}

type Translate = (key: keyof PlannerMessages, values?: Record<string, string | number>) => string
type ImportResult = Omit<ReturnType<typeof importCompletedCourses>, 'state'>
const EMPTY_COURSES: readonly Course[] = []
const EMPTY_SKILLS: readonly Skill[] = []
const EMPTY_CODES: readonly string[] = []
const PAGE_SIZE = 7
const ORDER_ISSUES = new Set<PlannerIssue['kind']>(['prerequisite', 'prerequisite-order', 'corequisite', 'requirement-set', 'exclusion', 'order'])

export function PlannerPage({
  state, onChange, courses = EMPTY_COURSES, skills = EMPTY_SKILLS, catalogIsSample = true,
  completedCourseIds = EMPTY_CODES, saveControl, rules = PLANNER_RULES,
}: PlannerPageProps) {
  const { lang } = useLanguage()
  const messages: PlannerMessages = { en, fr, zh }[lang]
  const t: Translate = (key, values) => Object.entries(values ?? {}).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), messages[key],
  )
  usePageTitle(t('title'))

  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [level, setLevel] = useState('')
  const [breadth, setBreadth] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [catalogExpanded, setCatalogExpanded] = useState(false)
  const [paste, setPaste] = useState('')
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [lengthBlocked, setLengthBlocked] = useState(false)
  const [pickedCourse, setPickedCourse] = useState<string | null>(null)
  const [dragCode, setDragCode] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<PlannerTerm['id'] | null>(null)
  const [lastEdit, setLastEdit] = useState<{ course: string; term?: PlannerTerm } | null>(null)
  const page = useRef<HTMLElement>(null)
  const picker = useRef<HTMLDialogElement>(null)
  const checks = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    if (pickedCourse && !picker.current?.open) picker.current?.showModal()
  }, [pickedCourse])

  const catalog = useMemo(() => buildPlannerCatalog(courses, CALENDAR_COURSES, catalogIsSample), [courses, catalogIsSample])
  const calendarYears = catalogIsSample ? [] : [...new Set(courses.map(course => course.calendar_year))].sort()
  const skillLabels = useMemo(() => new Map(skills.map(skill => [skill.skill_id, skill.label])), [skills])
  const issues = useMemo(() => evaluatePlan(state, catalog, rules, completedCourseIds), [state, catalog, rules, completedCourseIds])
  const conflicts = issues.filter(issue => issue.kind !== 'manual')
  // Most courses share the same GPA and program check, so courses are listed once per check.
  const manualChecks = new Map<string, { issue: Extract<PlannerIssue, { kind: 'manual' }>; courses: string[] }>()
  for (const issue of issues) {
    if (issue.kind !== 'manual') continue
    const entry = manualChecks.get(issue.checks.join()) ?? { issue, courses: [] }
    entry.courses.push(issue.course)
    manualChecks.set(issue.checks.join(), entry)
  }
  const attention = conflicts.length + manualChecks.size
  const terms = planTerms(state)
  const profileCompleted = new Set(completedCourseCodes({ ...state, completed: [] }, completedCourseIds))
  const completed = completedCourseCodes(state, completedCourseIds)
  const completedSet = new Set(completed)
  const scheduled = new Map(terms.flatMap(term => (state.terms[term.id] ?? [])
    .filter(code => !completedSet.has(code)).map(code => [code, term] as const)))
  const fifthYearOccupied = [...scheduled.values()].some(term => term.year === 5)
  const codeQuery = query.toUpperCase().replace(/\s/g, '')
  const hasCatalogFilter = Boolean(codeQuery || subject || level || breadth)
  const subjects = [...new Set([...catalog.keys()].map(id => id.slice(0, 3)))].sort()
  const levels = [...new Set([...catalog.keys()].map(id => id[3]))].sort()
  const filtered = [...catalog.values()].filter(course =>
    (!subject || course.id.startsWith(subject)) && (!level || course.id[3] === level) &&
    (!breadth || course.breadth?.includes(Number(breadth))) &&
    (course.id.includes(codeQuery) || course.title.toLowerCase().includes(query.trim().toLowerCase())),
    // Electives for a breadth category usually start with A-level courses.
  ).sort((a, b) => (breadth ? a.id[3].localeCompare(b.id[3]) : 0) || a.id.localeCompare(b.id))
  const selected = pickedCourse ? catalog.get(pickedCourse) : undefined
  const selectedTerm = pickedCourse ? scheduled.get(pickedCourse) : undefined
  const breadthCredits = breadthProgress(completed, [...scheduled.keys()], catalog)
  const breadthDone = breadthCredits.filter(row => row.completed >= BREADTH_CREDITS).length
  const breadthTotal = breadthCredits.filter(row => row.completed + row.planned >= BREADTH_CREDITS).length
  const credits = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 })
  const plurals = new Intl.PluralRules(lang)
  const currentYear = new Date().getFullYear()
  const yearOptions = [...new Set([state.startYear, ...Array.from({ length: 11 }, (_, index) => currentYear - 6 + index)])].sort((a, b) => a - b)

  function changeLength(years: 4 | 5) {
    const blocked = years === 4 && fifthYearOccupied
    setLengthBlocked(blocked)
    if (blocked) return
    const nextTerms = { ...state.terms }
    for (const term of terms) {
      if (term.year > years) delete nextTerms[term.id]
    }
    onChange({ ...state, years, terms: nextTerms })
  }

  function importCourses(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = importCompletedCourses(paste, state, catalog, completedCourseIds)
    setImportResult({ added: result.added, duplicates: result.duplicates, unknown: result.unknown })
    if (result.state !== state) onChange(result.state)
    if (result.added.length || result.duplicates.length) setPaste(result.unknown.join(' '))
  }

  function browseBreadth(index: number) {
    setBreadth(String(index))
    setQuery('')
    setSubject('')
    setLevel('')
    setLimit(PAGE_SIZE)
    const catalogue = page.current?.querySelector<HTMLElement>('.planner-catalog')
    catalogue?.scrollIntoView({ block: 'start' })
    catalogue?.querySelector<HTMLElement>('[data-filter="breadth"]')?.focus({ preventScroll: true })
  }

  function focusCourse(term: PlannerTerm, id: string) {
    requestAnimationFrame(() => page.current?.querySelector<HTMLElement>(`[data-term="${term.id}"] [data-course="${id}"] button`)?.focus())
  }

  function moveTo(id: string, term: PlannerTerm, fromPicker: boolean) {
    const next = placeCourse(state, id, term.id, completedCourseIds)
    if (next === state) return
    onChange(next)
    setLastEdit({ course: id, term })
    if (fromPicker) {
      picker.current?.close()
      focusCourse(term, id)
    }
  }

  function removePlanned(id: string) {
    const term = scheduled.get(id)
    onChange(removeCourse(state, id))
    setLastEdit({ course: id })
    picker.current?.close()
    requestAnimationFrame(() => page.current?.querySelector<HTMLElement>(`[data-term="${term?.id}"]`)?.focus({ preventScroll: true }))
  }

  function startDrag(event: DragEvent<HTMLButtonElement>, id: string) {
    event.dataTransfer.setData('text/plain', id)
    event.dataTransfer.effectAllowed = scheduled.has(id) ? 'move' : 'copy'
    setDragCode(id)
  }

  function stopDrag() {
    setDragCode(null)
    setDropTarget(null)
  }

  function showChecks() {
    checks.current?.scrollIntoView({ block: 'start' })
    checks.current?.focus({ preventScroll: true })
  }

  function clearPlan() {
    if (!window.confirm(t('clearConfirm'))) return
    onChange({ ...state, program: 'custom', terms: {}, prefilled: undefined })
    setLastEdit(null)
  }

  function requirementText(id: string) {
    const rule = rules.courseRules[id]
    if (!rule) return t('noPrerequisiteData')
    const either = new Intl.ListFormat(lang, { type: 'disjunction' })
    const list = (groups: readonly (readonly string[])[]) => groups.map(group => either.format(group)).join(' + ')
    return [
      rule.prerequisites?.length ? !rule.prerequisiteText && t('requires', { related: list(rule.prerequisites) })
        : !rule.minimumPriorCredits && !rule.manualChecks?.length && t('noCoursePrerequisite'),
      rule.minimumPriorCredits && t('requiresCredits', { credits: credits.format(rule.minimumPriorCredits) }),
      rule.corequisites?.length && !rule.corequisiteText ? t('requiresTogether', { related: list(rule.corequisites) }) : '',
      (rule.prerequisiteText || rule.corequisiteText || rule.manualChecks?.length) && t('readCalendar'),
    ].filter(Boolean).join(' ')
  }

  function termLabel(term: PlannerTerm) {
    return t('termChoice', { year: term.year, term: `${t(term.season)} ${term.calendarYear}` })
  }

  function creditLabel(value: number) {
    return t(plurals.select(value) === 'one' ? 'creditOne' : 'credit', { credits: credits.format(value) })
  }

  function skillText(course: PlannerCourse | undefined) {
    if (!state.showSkills || !course?.skillIds?.length) return null
    const labels = course.skillIds.map(id => skillLabels.get(id)).filter(Boolean)
    if (!labels.length) return null
    return <span className="planner-course-skills" aria-label={t('mappedSkills')}>{labels.join(' · ')}</span>
  }

  function issueText(issue: PlannerIssue) {
    if (issue.kind === 'term-credits') return t(issue.kind, { credits: credits.format(issue.credits), limit: credits.format(issue.limit) })
    if (issue.kind === 'prior-credits') return t(issue.kind, { course: issue.course, credits: credits.format(issue.credits), limit: credits.format(issue.limit) })
    if (issue.kind === 'requirement-set') return t(issue.kind, { course: issue.course, related: issue.text })
    if (issue.kind === 'manual') {
      const labels = issue.checks.map(check => t(check === 'program' ? 'programStatus' : check === 'calendar' ? 'otherConditions' : check))
      return t(issue.kind, { course: issue.course, checks: new Intl.ListFormat(lang).format(labels) })
    }
    return t(issue.kind, { course: issue.course, related: new Intl.ListFormat(lang, { type: issue.kind === 'prerequisite' || issue.kind === 'prerequisite-order' || issue.kind === 'corequisite' ? 'disjunction' : 'conjunction' }).format(issue.related) })
  }

  return (
    <section className="planner-page" ref={page}>
      <header className="planner-hero">
        <div className="planner-hero-main">
          <div><h1>{t('title')}</h1><p>{t('intro')}</p></div>
          <div className="planner-toolbar planner-no-print">
            {saveControl}
            {scheduled.size > 0 && <button className="planner-button" type="button" onClick={clearPlan}>{t('clear')}</button>}
            <button className="planner-button" type="button" onClick={() => window.print()}>{t('print')}</button>
          </div>
        </div>
        <div className="planner-setup planner-no-print">
          <label>{t('program')}
            <select value={state.program} onChange={(event) => {
              const program = event.target.value as PlannerProgram
              onChange(applyProgram(state, program, SAMPLE_PROGRAMS[program], completedCourseIds, SAMPLE_PROGRAMS[state.program]))
            }}>
              {PROGRAMS.map(program => <option key={program} value={program}>{t(program)}</option>)}
            </select>
          </label>
          <label>{t('calendarYear')}
            <select value={state.startYear} onChange={event => onChange({ ...state, startYear: Number(event.target.value) })}>
              {yearOptions.map(year => <option value={year} key={year}>{year}–{year + 1}</option>)}
            </select>
          </label>
          <label>{t('duration')}
            <select value={state.years} onChange={event => changeLength(event.target.value === '5' ? 5 : 4)}>
              <option value="4">{t('fourYears')}</option>
              <option value="5">{t('fiveYears')}</option>
            </select>
          </label>
          <p className="planner-template-note">{t('templateNote')}</p>
          {lengthBlocked && fifthYearOccupied && <p className="planner-length-note" role="status">{t('yearFiveOccupied')}</p>}
        </div>
        <p className="planner-print-only">{t(state.program)} · {state.startYear}–{state.startYear + 1} · {t(state.years === 5 ? 'fiveYears' : 'fourYears')}</p>
      </header>

      <nav className="planner-sources" aria-label={t('sourceHeading')}>
        <span>{t('sourceHeading')}</span>
        <a href={CALENDAR_LINK} target="_blank" rel="noreferrer">{t('calendar')} {calendarYears.join(', ')}</a>
        <a href={DEGREE_EXPLORER_LINK} target="_blank" rel="noreferrer">{t('degreeExplorer')}</a>
        <a href={TIMETABLE_LINK} target="_blank" rel="noreferrer">{t('timetable')}</a>
      </nav>

      <div className="planner-workspace">
        <aside className="planner-sidebar planner-no-print" aria-label={t('catalog')}>
          <section className="planner-catalog" aria-labelledby="planner-catalog-title">
            <h2 id="planner-catalog-title">{t('catalog')}</h2>
            <p className="planner-help"><span className="planner-mouse-help">{t('dragAssist')}</span><span className="planner-touch-help">{t('catalogAssist')}</span></p>
            <div className="planner-filters">
              <label className="planner-search">{t('search')}
                <input type="search" value={query} placeholder={t('searchPlaceholder')} onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE) }} />
              </label>
              <label>{t('subject')}
                <select value={subject} onChange={event => { setSubject(event.target.value); setLimit(PAGE_SIZE) }}>
                  <option value="">{t('allSubjects')}</option>{subjects.map(option => <option key={option}>{option}</option>)}
                </select>
              </label>
              <label>{t('level')}
                <select value={level} onChange={event => { setLevel(event.target.value); setLimit(PAGE_SIZE) }}>
                  <option value="">{t('allLevels')}</option>{levels.map(option => <option key={option}>{option}</option>)}
                </select>
              </label>
              <label className="planner-search">{t('breadth')}
                <select data-filter="breadth" value={breadth} onChange={event => { setBreadth(event.target.value); setLimit(PAGE_SIZE) }}>
                  <option value="">{t('allBreadth')}</option>{BREADTH.map((key, index) => <option key={key} value={index}>{t(key)}</option>)}
                </select>
              </label>
            </div>
            {!hasCatalogFilter && <button className="planner-browse" type="button" aria-expanded={catalogExpanded}
              aria-controls="planner-catalog-results" onClick={() => setCatalogExpanded(!catalogExpanded)}>
              {t(catalogExpanded ? 'hideCourses' : 'browseCourses')}
            </button>}
            <div id="planner-catalog-results" className="planner-catalog-results" data-expanded={catalogExpanded || hasCatalogFilter}>
              <p className="planner-results" role="status">{t('results', { count: filtered.length })}</p>
              {filtered.length ? (
                <ul className="planner-catalog-list" tabIndex={filtered.length > 3 ? 0 : undefined} aria-label={t('catalog')}>
                  {filtered.slice(0, limit).map(course => {
                    const placement = scheduled.get(course.id)
                    return <li key={course.id} data-course={course.id}>
                      <button type="button" onClick={() => setPickedCourse(course.id)} draggable={!completedSet.has(course.id)}
                        disabled={completedSet.has(course.id)} onDragStart={event => startDrag(event, course.id)} onDragEnd={stopDrag}>
                        <span className="planner-catalog-item-main"><strong>{course.id}</strong><span>{course.title}</span>{skillText(course)}</span>
                        <span className="planner-course-meta">
                          {completedSet.has(course.id) ? t('completed') : placement ? termLabel(placement) : creditLabel(course.credits)}
                          {course.sample && <span className="planner-sample">{t('sample')}</span>}
                        </span>
                      </button>
                    </li>
                  })}
                </ul>
              ) : <p className="planner-help">{t('noResults')}</p>}
              {filtered.length > limit && <button className="planner-more" type="button" onClick={() => setLimit(limit + PAGE_SIZE)}>{t('moreCourses')}</button>}
            </div>
            <label className="planner-skills"><input type="checkbox" checked={state.showSkills} onChange={event => onChange({ ...state, showSkills: event.target.checked })} />{t('showSkills')}</label>
          </section>

          <details className="planner-completed">
            <summary>{t('completed')} <span>{completed.length}</span></summary>
            <div className="planner-completed-content">
              <form onSubmit={importCourses}>
                <label htmlFor="planner-paste">{t('pasteCourses')}</label>
                <textarea id="planner-paste" rows={3} maxLength={4000} value={paste} onChange={event => setPaste(event.target.value)} placeholder="CSCA08, MATA31H3" aria-describedby="planner-paste-hint" />
                <p className="planner-help" id="planner-paste-hint">{t('pasteHint')}</p>
                <button className="planner-button" type="submit" disabled={!paste.trim()}>{t('addCompleted')}</button>
              </form>
              {importResult && <div className="planner-import-result" role="status">
                {!!importResult.added.length && <p>{t('added', { count: importResult.added.length })}</p>}
                {!!importResult.duplicates.length && <p>{t('duplicates', { courses: importResult.duplicates.join(', ') })}</p>}
                {!!importResult.unknown.length && <p>{t('unknown', { courses: importResult.unknown.join(', ') })}</p>}
              </div>}
              {completed.length ? <ul className="planner-completed-list">
                {completed.map(id => <li key={id}>
                  <strong>{id}</strong>
                  {profileCompleted.has(id) && <span>{t('completedAccount')}</span>}
                  {state.completed.includes(id) && <button type="button" aria-label={t('remove', { course: id })}
                    onClick={() => onChange({ ...state, completed: state.completed.filter(code => code !== id) })}>×</button>}
                </li>)}
              </ul> : <p className="planner-help">{t('noneCompleted')}</p>}
            </div>
          </details>
        </aside>

        <div className="planner-board">
          <div className="planner-board-heading">
            <h2>{t('plan')}</h2>
            <button className="planner-indicator planner-no-print" type="button" onClick={showChecks}>{attention ? t('attention', { count: attention }) : t('issues')}</button>
          </div>
          <dl className="planner-metrics">
            <div><dt>{t('plannedLabel')}</dt><dd>{credits.format(totalCredits([...scheduled.keys()], catalog))}</dd></div>
            <div><dt>{t('completedLabel')}</dt><dd>{credits.format(totalCredits(completed, catalog))}</dd></div>
            {rules.creditTarget !== undefined && <div><dt>{t('creditTarget')}</dt><dd>{credits.format(rules.creditTarget)}</dd></div>}
          </dl>
          <section className="planner-breadth" aria-labelledby="planner-breadth-title">
            <h3 id="planner-breadth-title">{t('breadth')} <span>{t('breadthCount', { done: breadthDone, count: breadthTotal })}</span></h3>
            <ul>{BREADTH.map((key, index) => {
              const { completed: done, planned } = breadthCredits[index]
              const status = done >= BREADTH_CREDITS ? 'completed' : done + planned >= BREADTH_CREDITS ? 'breadthPlanned' : 'breadthMissing'
              return <li key={key} data-status={status}>
                <strong>{t(key)}</strong>
                {done > 0 && <span>{t('completed')} · {creditLabel(done)}</span>}
                {planned > 0 && <span>{t('breadthPlanned')} · {creditLabel(planned)}</span>}
                {status === 'breadthMissing' && <span>{t(status)} · {creditLabel(BREADTH_CREDITS - done - planned)}</span>}
                {status === 'breadthMissing' && <button className="planner-no-print" type="button" aria-label={t('breadthFind', { category: t(key) })}
                  onClick={() => browseBreadth(index)}>{t('findCourses')}</button>}
              </li>
            })}</ul>
            <p className="planner-help">{t('breadthNote')}</p>
          </section>
          {completed.length > 0 && <p className="planner-print-only"><strong>{t('completed')} </strong>{completed.join(', ')}</p>}
          <p className="planner-status" role="status">{lastEdit && (lastEdit.term ? t('placement', {
            course: lastEdit.course, year: lastEdit.term.year, term: t(lastEdit.term.season),
          }) : t('removed', { course: lastEdit.course }))}</p>
          {Array.from({ length: state.years }, (_, index) => {
            const yearTerms = terms.slice(index * 3, index * 3 + 3)
            const heading = `planner-year-${index + 1}`
            return <section className="planner-year" aria-labelledby={heading} key={heading}>
              <h3 id={heading}>{t('year', { year: index + 1 })}<span>{state.startYear + index}–{state.startYear + index + 1}</span></h3>
              <div className="planner-year-terms">
                {yearTerms.map(term => {
                  const termCourses = (state.terms[term.id] ?? []).filter(code => !completedSet.has(code))
                  return <section className="planner-term" key={term.id} data-term={term.id} data-drop-target={dropTarget === term.id || undefined}
                    aria-label={termLabel(term)} tabIndex={-1} onDragOver={event => {
                      if (!dragCode) return
                      event.preventDefault()
                      event.dataTransfer.dropEffect = scheduled.has(dragCode) ? 'move' : 'copy'
                      setDropTarget(term.id)
                    }} onDragLeave={event => {
                      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropTarget(null)
                    }} onDrop={event => {
                      if (!dragCode) return
                      event.preventDefault()
                      moveTo(dragCode, term, false)
                      stopDrag()
                    }}>
                    <header><h4>{t(term.season)} <span>{term.calendarYear}</span></h4><span>{creditLabel(totalCredits(termCourses, catalog))}</span></header>
                    {termCourses.length ? <ul>
                      {termCourses.map(id => {
                        const course = catalog.get(id)
                        return <li className="planner-course" key={id} data-course={id}>
                          <button type="button" draggable onDragStart={event => startDrag(event, id)} onDragEnd={stopDrag}
                            aria-label={t('move', { course: id })} onClick={() => setPickedCourse(id)}>
                            <span className="planner-course-code"><strong>{id}</strong><span>{credits.format(course?.credits ?? courseCredits(id))}</span></span>
                            <span>{course?.title ?? t('unknownTitle')}</span>{skillText(course)}
                            {course?.sample && <span className="planner-sample">{t('sample')}</span>}
                          </button>
                          {issues.filter(issue => ORDER_ISSUES.has(issue.kind) && 'course' in issue && issue.course === id)
                            .map((issue, index) => <p className="planner-course-alert" key={`${issue.kind}-${index}`}>{issueText(issue)}</p>)}
                        </li>
                      })}
                    </ul> : <p>{t('emptyTerm')}</p>}
                  </section>
                })}
              </div>
            </section>
          })}

          <section className="planner-checks" ref={checks} tabIndex={-1} aria-labelledby="planner-checks-title">
            <h2 id="planner-checks-title">{t('issues')}</h2>
            <p>{rules === PLANNER_RULES && t('ruleScope')} {rules.calendarYear && t('ruleYear', { year: rules.calendarYear })}</p>
            <p>{t('creditNote')}</p>
            <p>{t('manualNote')}</p>
            {completed.some(code => !catalog.has(code)) && <p>{t('uncatalogued')}</p>}
            {attention ? <ul>
              {conflicts.map((issue, index) => <li className="planner-issue" data-kind={issue.kind} key={`${issue.kind}-${issue.term}-${index}`}>
                <span>{termLabel(terms.find(term => term.id === issue.term)!)}</span><p>{issueText(issue)}</p>
              </li>)}
              {[...manualChecks.values()].map(({ issue, courses: ids }) => <li className="planner-issue" data-kind="manual" key={issue.checks.join()}>
                <p>{issueText({ ...issue, course: new Intl.ListFormat(lang).format(ids) })}</p>
              </li>)}
            </ul> : <p className="planner-check-state">{t('noIssues')}</p>}
          </section>
        </div>
      </div>

      <dialog className="planner-picker planner-no-print" ref={picker} aria-labelledby="planner-picker-title" onClose={() => setPickedCourse(null)}>
        {pickedCourse && <>
          <header>
            <div><h2 id="planner-picker-title">{t('chooseTerm', { course: pickedCourse })}</h2><p>{selected?.title ?? t('unknownTitle')}</p></div>
            <button className="planner-picker-close" type="button" aria-label={t('close')} onClick={() => picker.current?.close()}>×</button>
          </header>
          {(selected?.officialUrl || selected?.calendarYear) && <p className="planner-picker-source">
            {selected.calendarYear && <span>{selected.calendarYear}</span>}
            {!!selected.breadth?.length && <span>{selected.breadth.map(index => t(BREADTH[index])).join(' / ')}</span>}
            {selected.officialUrl && <a href={selected.officialUrl} target="_blank" rel="noreferrer">{t('info')}</a>}
            {selected.sample && <span className="planner-sample">{t('sample')}</span>}
          </p>}
          <p className="planner-help">{requirementText(pickedCourse)}</p>
          {selected?.prerequisiteNote && <p className="planner-help">{selected.prerequisiteNote}</p>}
          <div className="planner-picker-years">
            {Array.from({ length: state.years }, (_, index) => (
              <fieldset key={index}>
                <legend>{t('year', { year: index + 1 })}</legend>
                {terms.slice(index * 3, index * 3 + 3).map(term => <button type="button" key={term.id} disabled={selectedTerm?.id === term.id}
                  aria-label={termLabel(term)} data-pick-term={term.id} onClick={() => moveTo(pickedCourse, term, true)}>{t(term.season)} <small>{term.calendarYear}</small></button>)}
              </fieldset>
            ))}
          </div>
          {selectedTerm && <button className="planner-button planner-remove" type="button" onClick={() => removePlanned(pickedCourse)}>{t('remove', { course: pickedCourse })}</button>}
        </>}
      </dialog>
    </section>
  )
}
