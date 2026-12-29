import { useLayoutEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from 'react'
import { Surface } from '../../components/Surface'
import { useResultMotion } from '../../components/useResultMotion'
import { revealPlacedCourse } from './plannerPlacementMotion'
import type { Course, Skill } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import en, { type PlannerMessages } from './en'
import fr from './fr'
import zh from './zh'
import {
  BREADTH, BREADTH_CREDITS, DOUBLE_DEGREE_CREDITS, PROGRAMS, applyProgram, breadthProgress, buildPlannerCatalog,
  completedCourseCodes, courseCredits, evaluatePlan, importCompletedCourses,
  placeCourse, planTerms, removeCourse, totalCredits,
  type PlannerCourse, type PlannerIssue, type PlannerProgram, type PlannerRuleSet, type PlannerState, type PlannerTerm,
} from './model'
import { CALENDAR_LINK, DEGREE_EXPLORER_LINK, PLANNER_COURSES, PLANNER_RULES, SAMPLE_PROGRAMS, TIMETABLE_LINK } from './sampleData'
import { COURSE_BY_ID, matchesCourse } from './courseMap'
import { CourseSkills } from './CourseSkills'
import { plannerLabels } from './plannerLabels'
import './planner.css'
import './plannerPlacementMotion.css'

interface PlannerPageProps {
  state: PlannerState
  planName?: string
  resetId?: number
  onChange: (state: PlannerState) => void
  courses?: readonly Course[]
  skills?: readonly Skill[]
  catalogIsSample?: boolean
  completedCourseIds?: readonly string[]
  saveControl?: ReactNode
  optionsBar?: ReactNode
  rules?: PlannerRuleSet
  demoMap?: boolean
  requestedCourse?: string | null
  onRequestHandled?: () => void
}

type ImportResult = Omit<ReturnType<typeof importCompletedCourses>, 'state'>
type ManualIssue = Extract<PlannerIssue, { kind: 'manual' }>
const EMPTY_COURSES: readonly Course[] = []
const EMPTY_SKILLS: readonly Skill[] = []
const EMPTY_CODES: readonly string[] = []
const PAGE_SIZE = 7
const ORDER_ISSUES = new Set<PlannerIssue['kind']>(['prerequisite', 'prerequisite-order', 'corequisite', 'requirement-set', 'exclusion', 'order'])

export function PlannerPage({
  state, onChange, courses = EMPTY_COURSES, skills = EMPTY_SKILLS, catalogIsSample = true,
  completedCourseIds = EMPTY_CODES, saveControl, optionsBar, rules = PLANNER_RULES,
  demoMap = false, requestedCourse = null, onRequestHandled, resetId, planName,
}: PlannerPageProps) {
  const { lang } = useLanguage()
  const messages: PlannerMessages = { en, fr, zh }[lang]
  const { t, issueText, credits } = plannerLabels(messages, lang)
  usePageTitle(t('title'))

  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [level, setLevel] = useState('')
  const [breadth, setBreadth] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [catalogExpanded, setCatalogExpanded] = useState(false)
  const [lengthBlocked, setLengthBlocked] = useState(false)
  const [manualPick, setPickedCourse] = useState<string | null>(null)
  const [dragCode, setDragCode] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<PlannerTerm['id'] | null>(null)
  const [lastEdit, setLastEdit] = useState<{ course: string; term?: PlannerTerm } | null>(null)
  const revealPlacement = useRef(false)
  const page = useRef<HTMLElement>(null)
  const checks = useRef<HTMLElement>(null)
  const catalogResults = useResultMotion<HTMLDivElement>(JSON.stringify([query, subject, level, breadth, limit, catalogExpanded]))
  const metrics = useResultMotion<HTMLDListElement>(state.terms)

  const catalog = useMemo(() => buildPlannerCatalog(courses, PLANNER_COURSES, catalogIsSample), [courses, catalogIsSample])
  const calendarYears = [...new Set([
    ...(rules.calendarYear ? [rules.calendarYear] : []),
    ...(!catalogIsSample ? courses.map(course => course.calendar_year) : []),
  ])].sort()
  const skillLabels = useMemo(() => new Map(skills.map(skill => [skill.skill_id, skill.label])), [skills])
  const issues = useMemo(() => evaluatePlan(state, catalog, rules, completedCourseIds), [state, catalog, rules, completedCourseIds])
  const conflicts = issues.filter(issue => issue.kind !== 'manual')
  const manualChecks = new Map<string, { issue: ManualIssue; courses: string[]; terms: Set<PlannerTerm['id']> }>()
  for (const issue of issues) {
    if (issue.kind !== 'manual') continue
    const key = [...issue.checks].sort().join()
    const entry = manualChecks.get(key) ?? { issue, courses: [], terms: new Set<PlannerTerm['id']>() }
    entry.courses.push(issue.course)
    entry.terms.add(issue.term)
    manualChecks.set(key, entry)
  }
  const terms = planTerms(state)
  const profileCompleted = new Set(completedCourseCodes({ ...state, completed: [] }, completedCourseIds))
  const completed = completedCourseCodes(state, completedCourseIds)
  const completedSet = new Set(completed)
  const alreadyCompleted = requestedCourse && completedSet.has(requestedCourse) ? requestedCourse : null
  const pickedCourse = manualPick ?? (alreadyCompleted ? null : requestedCourse)
  const targetPlan = planName || t(state.program)
  function closePicker() {
    setPickedCourse(null)
    if (requestedCourse) onRequestHandled?.()
  }
  const scheduled = new Map(terms.flatMap(term => (state.terms[term.id] ?? [])
    .filter(code => !completedSet.has(code)).map(code => [code, term] as const)))
  // Clear transient text as well as the stored courses on a full draft replacement.
  useLayoutEffect(() => {
    if (!resetId) return
    revealPlacement.current = false
    setLastEdit(null)
    setPickedCourse(null)
    setLengthBlocked(false)
    setQuery('')
    setLevel('')
    setSubject('')
    setBreadth('')
    setLimit(PAGE_SIZE)
    setCatalogExpanded(false)
    setDragCode(null)
    setDropTarget(null)
  }, [resetId])
  const missing = [...completed, ...scheduled.keys()].filter(code => !catalog.has(code))
  const attention = conflicts.length + manualChecks.size + missing.length
  const fifthYearOccupied = [...scheduled.values()].some(term => term.year === 5)
  const codeQuery = query.toUpperCase().replace(/\s/g, '')
  const hasCatalogFilter = Boolean(codeQuery || subject || level || breadth)
  const subjects = useMemo(() => [...new Set([...catalog.keys()].map(id => id.slice(0, 3)))].sort(), [catalog])
  const levels = useMemo(() => [...new Set([...catalog.keys()].map(id => id[3]))].sort(), [catalog])
  const filtered = useMemo(() => {
    const titleQuery = query.trim().toLowerCase()
    return [...catalog.values()].filter(course => {
      if (subject && !course.id.startsWith(subject)) return false
      if (level && course.id[3] !== level) return false
      if (breadth && !course.breadth?.includes(Number(breadth))) return false
      const entry = demoMap && COURSE_BY_ID.get(course.id)
      return course.id.includes(codeQuery) || course.title.toLowerCase().includes(titleQuery) ||
        (entry && matchesCourse(entry, query))
    // Electives for a breadth category usually start with A-level courses.
    }).sort((a, b) => (breadth ? a.id[3].localeCompare(b.id[3]) : 0) || a.id.localeCompare(b.id))
  }, [catalog, query, codeQuery, subject, level, breadth, demoMap])
  const selected = pickedCourse ? catalog.get(pickedCourse) : undefined
  const selectedEntry = demoMap && selected && COURSE_BY_ID.get(selected.id)
  const selectedTerm = pickedCourse ? scheduled.get(pickedCourse) : undefined
  const breadthCredits = breadthProgress(completed, [...scheduled.keys()], catalog)
  const breadthDone = breadthCredits.filter(row => row.completed >= BREADTH_CREDITS).length
  const breadthTotal = breadthCredits.filter(row => row.completed + row.planned >= BREADTH_CREDITS).length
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

  // Deep-link navigation may keep the picker open through another render.
  // Wait for the committed term and closed dialog before moving focus.
  useLayoutEffect(() => {
    if (!revealPlacement.current || pickedCourse || !lastEdit?.term) return
    const target = page.current?.querySelector<HTMLButtonElement>(
      `[data-term="${lastEdit.term.id}"] [data-course="${lastEdit.course}"] button`,
    )
    if (!target) return
    const frame = requestAnimationFrame(() => {
      revealPlacement.current = false
      if (!target.isConnected) return
      revealPlacedCourse(target, window.innerHeight, () => matchMedia('(prefers-reduced-motion: reduce)').matches)
    })
    return () => cancelAnimationFrame(frame)
  }, [pickedCourse, lastEdit, state.terms, resetId])

  function moveTo(id: string, term: PlannerTerm, fromPicker: boolean) {
    const next = placeCourse(state, id, term.id, completedCourseIds)
    if (next === state) return
    revealPlacement.current = fromPicker
    onChange(next)
    setLastEdit({ course: id, term })
    if (fromPicker) closePicker()
  }

  function removePlanned(id: string) {
    revealPlacement.current = false
    const term = scheduled.get(id)
    onChange(removeCourse(state, id))
    setLastEdit({ course: id })
    closePicker()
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

  function showTerm(id: PlannerTerm['id']) {
    const target = page.current?.querySelector<HTMLElement>(`[data-term="${id}"]`)
    target?.scrollIntoView({ block: 'center' })
    target?.focus({ preventScroll: true })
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
    if (!state.showSkills || !course) return null
    const entry = demoMap && COURSE_BY_ID.get(course.id)
    if (entry) return <CourseSkills course={entry} compact />
    if (!course.skillIds?.length) return null
    const labels = course.skillIds.map(id => skillLabels.get(id)).filter(Boolean)
    if (!labels.length) return null
    return <span className="planner-course-skills" aria-label={t('mappedSkills')}>{labels.join(' · ')}</span>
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
        {optionsBar}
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

      {alreadyCompleted && <p className="planner-request-note" role="status">
        {t('alreadyCompleted', { course: alreadyCompleted })}
        <button type="button" className="planner-button" onClick={onRequestHandled}>{t('close')}</button>
      </p>}
      <div className="planner-workspace">
        <aside className="planner-sidebar planner-no-print" aria-label={t('catalog')}>
          <section className="planner-catalog" aria-labelledby="planner-catalog-title">
            <h2 id="planner-catalog-title">{t('catalog')}</h2>
            <p className="planner-help"><span className="planner-mouse-help">{t('dragAssist')}</span><span className="planner-touch-help">{t('catalogAssist')}</span></p>
            <div className="planner-filters">
              <label className="planner-search">{t('search')}
                <input type="search" value={query} placeholder={t(demoMap ? 'skillSearchPlaceholder' : 'searchPlaceholder')} onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE) }} />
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
            <label className="planner-skills"><input type="checkbox" checked={state.showSkills} onChange={event => onChange({ ...state, showSkills: event.target.checked })} />{t('showSkills')}</label>
            {!hasCatalogFilter && <button className="planner-browse" type="button" aria-expanded={catalogExpanded}
              aria-controls="planner-catalog-results" onClick={() => setCatalogExpanded(!catalogExpanded)}>
              {t(catalogExpanded ? 'hideCourses' : 'browseCourses')}
            </button>}
            <div id="planner-catalog-results" ref={catalogResults} className="planner-catalog-results" data-expanded={catalogExpanded || hasCatalogFilter}>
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
          </section>

          <CompletedCourses key={resetId} planName={targetPlan} state={state} catalog={catalog}
            completed={completed} completedCourseIds={completedCourseIds} profileCompleted={profileCompleted} onChange={onChange} />
        </aside>

        <div className="planner-board">
          <div className="planner-board-heading">
            <h2>{t('plan')}</h2>
            <button className="planner-indicator planner-no-print" type="button" onClick={showChecks}>{attention ? t('attention', { count: attention }) : t('issues')}</button>
          </div>
          <dl ref={metrics} className="planner-metrics">
            <div><dt>{t('plannedLabel')}</dt><dd>{credits.format(totalCredits([...scheduled.keys()], catalog))}</dd></div>
            <div><dt>{t('completedLabel')}</dt><dd>{credits.format(totalCredits(completed, catalog))}</dd></div>
            {rules.creditTarget !== undefined && <div>
              <dt><label htmlFor="planner-credit-target">{t('creditTarget')}</label></dt>
              <dd>
                <select id="planner-credit-target" className="planner-no-print" aria-describedby="planner-credit-target-note"
                  value={state.creditTarget ?? rules.creditTarget} onChange={event => onChange({
                    ...state, creditTarget: Number(event.target.value) === DOUBLE_DEGREE_CREDITS ? DOUBLE_DEGREE_CREDITS : undefined,
                  })}>
                  {[rules.creditTarget, DOUBLE_DEGREE_CREDITS].map(value => <option key={value} value={value}>{credits.format(value)}</option>)}
                </select>
                <span className="planner-print-only">{credits.format(state.creditTarget ?? rules.creditTarget)}</span>
              </dd>
            </div>}
          </dl>
          {rules.creditTarget !== undefined && <p id="planner-credit-target-note" className="planner-help planner-target-note planner-no-print">{t('creditTargetNote')}</p>}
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
          <p className="planner-status" role="status">{lastEdit && (
            <span key={lastEdit.course + ':' + lastEdit.term?.id}>
              {lastEdit.term ? t('placement', {
                course: lastEdit.course, year: lastEdit.term.year, term: t(lastEdit.term.season),
              }) : t('removed', { course: lastEdit.course })}
            </span>
          )}</p>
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
                        return <li className="planner-course" key={id} data-course={id}
                          data-placed={lastEdit?.course === id && lastEdit.term?.id === term.id || undefined}>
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
            {conflicts.length > 0 && <div className="planner-group">
              <h3>{t('scheduleChecks')} <small>{conflicts.length}</small></h3>
              <ul>{conflicts.map((issue, index) => {
                const term = terms.find(term => term.id === issue.term)!
                return <li className="planner-issue" data-kind={issue.kind} key={`${issue.kind}-${issue.term}-${index}`}>
                  <button type="button" onClick={() => showTerm(term.id)}>
                    <span>{termLabel(term)} <b aria-hidden="true">↗</b></span>{issueText(issue)}
                  </button>
                </li>
              })}</ul>
            </div>}
            {manualChecks.size > 0 && <div className="planner-group">
              <h3>{t('personalChecks')} <small>{manualChecks.size}</small></h3>
              <ul>{[...manualChecks].map(([key, check]) => <li className="planner-issue" data-kind="manual" key={key}>
                <div className="planner-manual-issue">
                  <p>{issueText({ ...check.issue, course: new Intl.ListFormat(lang).format(check.courses) })}</p>
                  <div className="planner-issue-terms">
                    {terms.filter(term => check.terms.has(term.id)).map(term => <button key={term.id} type="button" onClick={() => showTerm(term.id)}>
                      <span>{termLabel(term)} <b aria-hidden="true">↗</b></span>
                    </button>)}
                  </div>
                </div>
              </li>)}</ul>
            </div>}
            {!!missing.length && <div className="planner-group">
              <h3>{t('missingChecks')} <small>{missing.length}</small></h3>
              <p>{t('uncatalogued')} {missing.join(', ')}</p>
            </div>}
            {!attention && <p className="planner-check-state">{t('noIssues')}</p>}
          </section>
        </div>
      </div>

      {pickedCourse && <Surface kind="detail" className="planner-picker planner-no-print"
        title={t('chooseTerm', { course: pickedCourse })} historyEntry={!requestedCourse} onDismiss={closePicker}
        subtitle={<>{t('planName')} · <strong>{targetPlan}</strong> · {state.startYear}–{state.startYear + state.years}</>}
        footer={selectedTerm && <div className="planner-move-actions">
          <span>{t('currentTerm')} · {termLabel(selectedTerm)}</span>
          <button className="planner-button planner-remove" type="button" onClick={() => removePlanned(pickedCourse)}>{t('remove', { course: pickedCourse })}</button>
        </div>}>
          <p className="planner-picker-course">{selected?.title ?? t('unknownTitle')}</p>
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
          {selectedEntry && <div className="planner-picker-skills"><CourseSkills course={selectedEntry} /></div>}
      </Surface>}
    </section>
  )
}

interface CompletedProps {
  state: PlannerState
  planName: string
  catalog: ReadonlyMap<string, PlannerCourse>
  completed: string[]
  profileCompleted: Set<string>
  completedCourseIds: readonly string[]
  onChange: PlannerPageProps['onChange']
}

function CompletedCourses({ state, planName, catalog, completed, profileCompleted, completedCourseIds, onChange }: CompletedProps) {
  const { lang } = useLanguage()
  const { t } = plannerLabels({ en, fr, zh }[lang], lang)
  const [open, setOpen] = useState(false)
  const [paste, setPaste] = useState('')
  const [review, setReview] = useState<ReturnType<typeof importCompletedCourses> | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = importCompletedCourses(paste, state, catalog, completedCourseIds)
    if (next.added.length) setReview(next)
    else setResult(next)
  }

  function confirm() {
    if (!review) return
    // Recheck the preview if account completions or the catalog changed in the meantime.
    const next = importCompletedCourses(paste, state, catalog, completedCourseIds)
    if (JSON.stringify(next) !== JSON.stringify(review)) {
      setReview(null)
      setResult(null)
      return
    }
    setResult(next)
    onChange(next.state)
    setPaste(next.unknown.join(' '))
    setReview(null)
  }

  const feedback = review ?? result
  const affected = review?.added.filter(id => Object.values(state.terms).some(codes => codes?.includes(id))) ?? []
  return <>
    <button type="button" className="planner-completed" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {t('completed')} <span>{completed.length} <b aria-hidden="true">›</b></span>
    </button>
    {open && <Surface kind="task" title={t(review ? 'review' : 'completed')} subtitle={planName}
      onDismiss={() => { setOpen(false); setReview(null) }} onBack={review ? () => setReview(null) : undefined}
      footer={<div className="planner-step-actions" data-confirm={!!review}>
        <button type="button" className="planner-button" onClick={() => review ? setReview(null) : setOpen(false)}>
          {t(review ? 'back' : 'close')}
        </button>
        {review
          ? <button type="button" className="planner-button planner-primary" onClick={confirm}>{t('confirm')}</button>
          : <button type="submit" form="planner-import-completed" className="planner-button planner-primary" disabled={!paste.trim()}>{t('addCompleted')}</button>}
      </div>}>
      <div className="planner-completed-content">
        {review ? <>
          <p><strong>{t('addCompleted')} ({review.added.length})</strong></p>
          <p>{review.added.join(', ')}</p>
          {affected.length > 0 && <p className="planner-impact">{t('impacted')} · {affected.join(', ')}</p>}
        </> : <form id="planner-import-completed" onSubmit={preview}>
          <label htmlFor="planner-paste">{t('pasteCourses')}</label>
          <textarea id="planner-paste" rows={3} maxLength={4000} value={paste}
            onChange={event => { setPaste(event.target.value); setResult(null) }}
            placeholder="CSCA08, MATA31H3" aria-describedby="planner-paste-hint" />
          <p className="planner-help" id="planner-paste-hint">{t('pasteHint')}</p>
        </form>}
        {feedback && <div className="planner-import-result" role="status">
          {!review && !!feedback.added.length && <p>{t('added', { count: feedback.added.length })}</p>}
          {!!feedback.duplicates.length && <p>{t('duplicates', { courses: feedback.duplicates.join(', ') })}</p>}
          {!!feedback.unknown.length && <p>{t('unknown', { courses: feedback.unknown.join(', ') })}</p>}
        </div>}
        {!review && (completed.length ? <ul className="planner-completed-list">
          {completed.map(id => <li key={id}>
            <strong>{id}</strong>
            {profileCompleted.has(id) && <span>{t('completedAccount')}</span>}
            {state.completed.includes(id) && <button type="button" aria-label={t('remove', { course: id })}
              onClick={() => onChange({ ...state, completed: state.completed.filter(code => code !== id) })}>×</button>}
          </li>)}
        </ul> : <p className="planner-help">{t('noneCompleted')}</p>)}
      </div>
    </Surface>}
  </>
}
