import { useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { marketReturnFocus } from '../../components/marketReturnFocus'
import type { Opportunity } from '../../data/types'
import { displayDate } from '../../i18n/displayDate'
import type { Lang } from '../../i18n/lang'
import { sourceLink } from '../../lib/sourceLink'
import { localDay } from '../opportunities/criteria'
import { opportunityEligibilityNote } from '../opportunities/opportunityCopy'
import { homeMarket } from './desktopHomeData'
import {
  formatChange, formatWage, homeWeeklySlot, HomeSources, TrendChart, useHome, type HomeLayoutProps, type HomeSourcesProps,
} from './DesktopHome'
import './phoneHome.css'

const locales = { zh: 'zh-CN', en: 'en-CA', fr: 'fr-CA' }
const phoneWords = {
  zh: { tabs: ['课程', '技能', '活动', '市场'], steps: '首页四个板块，左右滑动切换', pick: '切换板块', change: '职位空缺，近四季平均和前四季比', until: '截止' },
  en: { tabs: ['Courses', 'Skills', 'Events', 'Market'], steps: 'Four home sections, swipe sideways', pick: 'Choose a section', change: 'Vacancies, latest four quarters vs previous four', until: 'Due' },
  fr: { tabs: ['Cours', 'Compétences', 'Activités', 'Marché'], steps: 'Quatre sections de l’accueil, à faire glisser', pick: 'Choisir une section', change: 'Postes vacants, quatre derniers trimestres contre les quatre précédents', until: 'Avant' },
}
/** The calendar day printed on the tile: an event's start, or a call's deadline. */
function tileDay(item: Opportunity): string | null {
  const field = item.kind === 'event' ? 'start' : 'deadline'
  if (item[`${field}_precision`] === 'date') return item[`${field}_date`]
  const at = item[`${field}_at`]
  if (item[`${field}_precision`] !== 'datetime' || !at || !Number.isFinite(Date.parse(at))) return null
  return localDay(new Date(at), item.timezone ?? 'America/Toronto')
}
function DayTile({ item, lang, empty }: { item: Opportunity; lang: Lang; empty: string }) {
  const day = tileDay(item)
  if (!day) return <span className="ph-day ph-day--text">{empty}</span>
  return <time className="ph-day" dateTime={day}>
    {item.kind !== 'event' && <small>{phoneWords[lang].until}</small>}
    <strong>{Number(day.slice(8, 10))}</strong>
    <small>{new Intl.DateTimeFormat(locales[lang], { month: 'short', timeZone: 'UTC' }).format(new Date(day.slice(0, 10) + 'T12:00:00Z'))}</small>
  </time>
}
function Go({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="ph-go" to={to}>{children}<span aria-hidden="true">→</span></Link>
}

function PhoneContent(props: HomeSourcesProps) {
  const { marketSource, courseSource, pathwaySource, opportunitySource, demo } = props
  const home = useHome(props)
  const { lang, t, copy, actions, actionKey } = home
  const location = useLocation()
  const rail = useRef<HTMLUListElement>(null)
  const cardsAt = useRef<(HTMLLIElement | null)[]>([])
  // A tapped card stays selected until the next hand scroll: on a wide screen the last cards share the end of the rail.
  const tapped = useRef(false)
  const [active, setActive] = useState(0)
  const release = () => { tapped.current = false }

  function stops() {
    const box = rail.current!, first = cardsAt.current[0]!.offsetLeft
    const last = cardsAt.current.at(-1)!
    const end = Math.max(0, last.offsetLeft + last.offsetWidth + first - box.clientWidth)
    return cardsAt.current.map(card => Math.min(end, card!.offsetLeft - first))
  }
  function follow() {
    if (tapped.current) return
    const at = rail.current!.scrollLeft, distance = stops().map(stop => Math.abs(stop - at))
    setActive(distance.lastIndexOf(Math.min(...distance)))
  }
  function go(index: number) {
    tapped.current = true
    setActive(index)
    rail.current!.scrollTo({ left: stops()[index],
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  const market = homeMarket(home.preview.occupation.noc_2021)
  const measured = market?.series.filter(point => point.vacancies !== null) ?? []
  const first = measured[0], latest = measured.at(-1)
  const whole = (value: number | null) => value == null ? copy.missing : new Intl.NumberFormat(locales[lang]).format(value)

  const cards = [
    { title: copy.courses, body: <>
      {actions.courses.length ? <>
        <ul>{actions.courses.map(course => <li key={course.id}>
          <a href={course.officialUrl} target="_blank" rel="noreferrer"><strong>{course.id}</strong><span>{course.title}</span></a>
          {course.alternatives.length > 0 && <small>{copy.either.replace('{course}', course.alternatives.join(' / '))}</small>}
        </li>)}</ul>
        <p>{actions.courses.some(course => course.openElective) ? copy.electiveNote : copy.courseNote}</p>
      </> : <p>{copy.courseEmpty}</p>}
      <div className="ph-pair">
        <Go to={home.courseLink}>{copy.openCourses}</Go>
        <Go to="/planner">{copy.openPlanner}</Go>
      </div>
    </> },
    { title: copy.skills, body: <>
      {home.loadingSkills ? <p role="status">{t('market.loading')}</p> : actions.skills.length ? <>
        <ul>{actions.skills.map(skill => <li key={skill.id} className="ph-skill">
          <strong>{skill.label}</strong><small>{home.skillMeta(skill)}</small>
          {(skill.basis === 'site-sample' || skill.basis === 'role-sample') && skill.d > 0 &&
            <span className="ph-bar" aria-hidden="true"><i style={{ width: skill.n / skill.d * 100 + '%' }} /></span>}
        </li>)}</ul>
        <p>{home.skillNote}</p>
      </> : <p>{[marketSource, courseSource, pathwaySource].some(home.unavailable) ? copy.dataUnavailable : copy.skillNone}</p>}
      <Go to={home.skillLink}>{copy.openSkills}</Go>
    </> },
    { title: copy.opportunity, body: <>
      {opportunitySource.phase === 'loading' ? <p role="status">{t('market.loading')}</p> : actions.opportunities.length ? <>
        <ul>{actions.opportunities.map(item => {
          const deadline = item.kind === 'event' ? home.eventDate(item, 'deadline') : null
          const eligibility = opportunityEligibilityNote(item)
          return <li key={item.opportunity_id} className="ph-event">
            <DayTile item={item} lang={lang} empty={item.kind === 'event' ? copy.noDate : copy.ongoing} />
            <div>
              <a href={(sourceLink(item.registration_url) ?? sourceLink(item.source_url))!} target="_blank" rel="noreferrer">{item.title}</a>
              <small>{home.reasonLabel(item, actions.opportunityReasons[item.opportunity_id])}{deadline ? ' · ' + copy.deadline + ': ' + deadline : ''}</small>
              {eligibility && <small>{copy.eligibility}: {eligibility.replace(/^Eligibility:\s*/i, '')}</small>}
            </div>
          </li>
        })}</ul>
        <p>{copy.opportunityNote}</p>
      </> : <p>{home.unavailable(opportunitySource) ? copy.dataUnavailable : copy.opportunityEmpty}</p>}
      <Go to="/opportunities">{copy.openOpportunity}</Go>
    </> },
    { title: copy.sectionMarket, body: <>
      {market ? <>
        <strong className="ph-change">{formatChange(market.change, locales[lang], copy.missing)}{market.change !== null && market.lowQuality && <sup>*</sup>}</strong>
        <p className="ph-basis">{phoneWords[lang].change}<b>{copy.officialClass}{lang === 'zh' ? '：' : ': '}{lang === 'zh' ? market.occupation.name_zh : market.occupation.name_en}</b></p>
        {measured.length > 0 && <TrendChart series={market.series} label={copy.chart} />}
        {first && latest && <p className="ph-ends"><span>{first.quarter}<b>{whole(first.vacancies)}</b></span><span>{latest.quarter}<b>{whole(latest.vacancies)}</b></span></p>}
        <dl>
          <div><dt>{copy.entry}</dt><dd>{formatWage(market.entryWage, locales[lang], copy.missing)}{market.entryWage != null && <small> CAD/h</small>}</dd></div>
          <div><dt>{copy.average}</dt><dd>{formatWage(market.averageWage, locales[lang], copy.missing)}{market.averageWage != null && <small> CAD/h</small>}</dd></div>
        </dl>
        <p>{copy.officialNote} {copy.source}: <a href={market.source.url} target="_blank" rel="noreferrer">Statistics Canada</a>{market.source.releasedOn && ' · ' + displayDate(market.source.releasedOn, lang)}</p>
        {market.lowQuality && <p>* {copy.caution}</p>}
      </> : <p>{copy.missing}</p>}
      <Link className="ph-go ov-market-entry" to="/market?view=official"
        onClick={event => marketReturnFocus.remember(location, history.state?.idx, event, event.currentTarget.target)}>
        {copy.moreMarket}<span aria-hidden="true">→</span></Link>
    </> },
  ]

  return <><section className="phone-home" aria-labelledby="ph-heading">
    <h1 id="ph-heading">{home.sentence}</h1>
    <ul className="ph-rail" ref={rail} tabIndex={0} aria-label={phoneWords[lang].steps} onScroll={follow}
      onPointerDown={release} onWheel={release} onKeyDown={release}>
      <li className="ph-line" aria-hidden="true"><svg viewBox="0 0 1246 180" preserveAspectRatio="none">
        <path d="M0 70L44 68C147 63 249 57 352 52C455 47 557 41 660 36C763 31 865 25 968 20C1060 15 1150 10 1246 6" vectorEffect="non-scaling-stroke" />
      </svg></li>
      {cards.map((card, index) => <li key={index} className="ph-card" ref={node => { cardsAt.current[index] = node }}>
        {index < 3 ? <span className="ph-dot" aria-hidden="true" />
          : <svg className="ph-star" viewBox="-16 -16 32 32" aria-hidden="true"><path d="M0 -15Q3 -3 15 0Q3 3 0 15Q-3 3 -15 0Q-3 -3 0 -15Z" /></svg>}
        <h2>{card.title}</h2>
        <div key={actionKey} className="ph-body">{card.body}</div>
      </li>)}
    </ul>
    <div className="ph-tabs" role="group" aria-label={phoneWords[lang].pick}>
      {phoneWords[lang].tabs.map((label, index) =>
        <button key={label} type="button" aria-pressed={active === index} onClick={() => go(index)}>{label}</button>)}
    </div>
    <span className="visually-hidden" role="status" aria-live="polite">{home.liveSummary}</span>
    {demo && <p className="ph-note">{copy.samplePreview}</p>}
    {home.partial && <p className="ph-note" role="note">{t('market.partialBanner')}</p>}
    {home.stale && <p className="ph-note" role="note">{t('overview.older')}</p>}
  </section>{homeWeeklySlot(props, actions.opportunities)}</>
}

export function PhoneHome({ market, demo, renderWeekly }: HomeLayoutProps) {
  return <HomeSources market={market} demo={demo}>{sources => <PhoneContent {...sources} renderWeekly={renderWeekly} />}</HomeSources>
}
