import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useCompact } from '../../components/Pocket'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { CALENDAR_COURSE_RULES, CALENDAR_COURSES, RULES_CALENDAR_YEAR } from './calendarCourses'
import { CourseTabs } from './CourseTabs'
import messages from './courseGuideMessages'
import { canonicalCourseCode } from './model'
import { LEVELS, PROGRAM_MAPS, programRoles, relationsOf, type CourseRole } from './programMaps'
import './courseGuide.css'

const COURSES = new Map(CALENDAR_COURSES.map(course => [course.id, course]))
const ROLE_ORDER: Record<CourseRole, number> = { required: 0, choose: 1, elective: 2 }
const DEFAULT_COURSE = 'STAB52H3'
const shortCode = (id: string) => id.replace(/H3$/, '')

export function CourseGuide({ completed = [] }: { completed?: readonly string[] }) {
  const { lang, t } = useLanguage()
  const m = messages[lang]
  usePageTitle(t('course.map'))
  const compact = useCompact()
  const [params, setParams] = useSearchParams()
  const program = PROGRAM_MAPS.find(item => item.id === params.get('program')) ?? PROGRAM_MAPS[0]
  const roles = useMemo(() => programRoles(program), [program])
  const electives = [...roles.values()].filter(role => role === 'elective').length
  const requested = canonicalCourseCode(params.get('course') ?? '')
  const selected = requested && COURSES.has(requested) ? requested
    : roles.has(DEFAULT_COURSE) ? DEFAULT_COURSE : program.required[0]
  const [wantsElectives, setWantsElectives] = useState(false)
  const showElectives = wantsElectives || roles.get(selected) === 'elective'
  const visible = [...roles].filter(([, role]) => showElectives || role !== 'elective').map(([id]) => id)
  const relations = useMemo(() => relationsOf(selected, CALENDAR_COURSE_RULES), [selected])
  const done = new Set(completed.map(canonicalCourseCode))
  const details = useRef<HTMLElement>(null)
  const moveFocus = useRef(false)

  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    details.current?.focus({ preventScroll: true })
    details.current?.scrollIntoView({ block: compact ? 'start' : 'nearest' })
  }, [selected, compact])

  function update(change: (next: URLSearchParams) => void) {
    const next = new URLSearchParams(params)
    change(next)
    setParams(next, { replace: true })
  }
  /** A link inside the details panel replaces that panel, so focus follows it. */
  function select(id: string, fromDetails = false) {
    moveFocus.current = fromDetails && id !== selected
    update(next => next.set('course', id))
  }

  const course = COURSES.get(selected)!
  const rule = CALENDAR_COURSE_RULES[selected] ?? {}
  const onMap = (id: string) => roles.has(id)
  const after = [...relations].filter(([, relation]) => relation === 'after').map(([id]) => id).sort()
  const role = roles.get(selected)

  const chip = (id: string) => COURSES.has(id)
    ? <button type="button" className="cg-chip" title={COURSES.get(id)!.title} onClick={() => select(id, true)}>
        <strong>{shortCode(id)}</strong> <span lang="en">{COURSES.get(id)!.title}</span>
      </button>
    : <span className="cg-chip">{id}</span>
  const chips = (list: readonly string[]) => <ul>{list.map(id => <li key={id}>{chip(id)}</li>)}</ul>

  /** Current UTSC options first; retired and other-campus codes stay in the calendar wording. */
  function group(options: readonly string[]) {
    const current = options.filter(id => COURSES.has(id))
    const shown = current.length ? current : options
    const main = shown.some(onMap) ? shown.filter(onMap) : shown.slice(0, 3)
    const rest = shown.filter(id => !main.includes(id))
    return <li key={options.join()}>
      {main.length > 1 && <span className="cg-any">{m.anyOf}</span>}
      {chips(main)}
      {rest.length > 0 && <details><summary>{m.otherNeeds(rest.length)}</summary>{chips(rest)}</details>}
    </li>
  }

  const otherLeads = after.filter(id => !onMap(id))
  const panel = <section className="cg-details" ref={details} tabIndex={-1} aria-labelledby="cg-selected">
    <h2 id="cg-selected">{selected} <span lang="en">{course.title}</span></h2>
    <p className="cg-role">{role ? m[role] : m.outside}{done.has(selected) && <> · ✓ {m.done}</>}</p>

    <h3>{m.needs}</h3>
    {rule.prerequisiteText ? <p>{m.needsText}</p>
      : rule.prerequisites?.length ? <ul className="cg-groups">{rule.prerequisites.map(group)}</ul>
        : !rule.minimumPriorCredits && !rule.manualChecks?.length && <p>{m.noNeeds}</p>}
    {rule.minimumPriorCredits && <p>{m.credits(new Intl.NumberFormat(lang).format(rule.minimumPriorCredits))}</p>}
    {!!rule.corequisites?.length && !rule.corequisiteText && <>
      <h3>{m.with}</h3><ul className="cg-groups">{rule.corequisites.map(group)}</ul>
    </>}
    {course.prerequisiteNote && <p className="cg-wording"><strong>{m.wording}</strong> <span lang="en">{course.prerequisiteNote}</span></p>}

    <h3>{m.leads}</h3>
    {after.some(onMap) ? <>{chips(after.filter(onMap))}<p className="cg-muted">{m.leadsNote}</p></> : <p>{m.noLeads}</p>}
    {otherLeads.length > 0 && <details key={selected}><summary>{m.otherLeads(otherLeads.length)}</summary>{chips(otherLeads)}</details>}

    <p className="cg-actions">
      <Link to={`/planner?course=${selected}`}>+ {m.add}</Link>
      <a href={course.officialUrl} target="_blank" rel="noreferrer">{m.calendar} ↗</a>
    </p>
  </section>

  return <div className="course-guide">
    <CourseTabs />
    <h1>{t('course.map')}</h1>
    <p className="cg-intro">{m.intro}</p>
    <div className="cg-controls">
      <label>{m.program}
        <select value={program.id} onChange={event => update(next => {
          next.set('program', event.target.value)
          next.delete('course')
        })}>
          {(['STA', 'CSC', 'MAT'] as const).map(subject => <optgroup key={subject} label={m[subject]}>
            {PROGRAM_MAPS.filter(item => item.subject === subject)
              .map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </optgroup>)}
        </select>
      </label>
      {electives > 0 && <label className="cg-toggle">
        <input type="checkbox" checked={showElectives} onChange={event => {
          setWantsElectives(event.target.checked)
          if (!event.target.checked && role === 'elective') update(next => next.delete('course'))
        }} /> {m.electives(electives)}
      </label>}
    </div>
    <div className="cg-layout">
      {compact && !visible.includes(selected) && panel}
      <div className="cg-map">
        {LEVELS.map(level => {
          const row = visible.filter(id => id[3] === level)
            .sort((a, b) => ROLE_ORDER[roles.get(a)!] - ROLE_ORDER[roles.get(b)!] || a.localeCompare(b))
          return row.length > 0 && <section key={level} className="cg-level" aria-labelledby={`cg-level-${level}`}>
            <h2 id={`cg-level-${level}`}>{m.level(level)}</h2>
            <ul>{row.map(id => {
              const state = id === selected ? 'selected' : relations.get(id)
              const labels = [
                state && m[state],
                roles.get(id) !== 'required' && m[roles.get(id)!],
                done.has(id) && `✓ ${m.done}`,
              ].filter(Boolean)
              return <li key={id}><button type="button" data-state={state} data-role={roles.get(id)}
                aria-pressed={id === selected} title={COURSES.get(id)?.title} onClick={() => select(id)}>
                <strong>{shortCode(id)}</strong>{labels.length > 0 && <small>{labels.join(' · ')}</small>}
              </button></li>
            })}</ul>
            {compact && selected[3] === level && visible.includes(selected) && panel}
          </section>
        })}
      </div>
      {!compact && panel}
    </div>
    <p className="cg-muted">{m.source(RULES_CALENDAR_YEAR)} {m.scope} <a href={program.url} target="_blank" rel="noreferrer">{m.official} ↗</a></p>
  </div>
}
