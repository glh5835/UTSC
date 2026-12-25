import { useId, useState } from 'react'
import { useDataVersion } from '../../data/DataVersionContext'
import { BEGINNER_LEVEL_LABELS, FORMAT_LABELS, OPPORTUNITY_KIND_LABELS, labelFor } from '../../data/labels'
import type { OpportunityReviewDecision } from '../../data/sources'
import type { Organizer, Opportunity } from '../../data/types'
import { displayDate } from '../../i18n/displayDate'
import { useLanguage } from '../../i18n/LanguageContext'
import type { Lang } from '../../i18n/lang'
import { calendarIssue, downloadCalendar, safeExternalUrl } from '../../lib/calendar'
import { FavoriteButton } from '../favorites/FavoritesContext'
import { ReadMore } from '../../components/Surface'
import { opportunityState, type OpportunityState } from './criteria'
import { OpportunityDetails } from './OpportunityDetails'
import './opportunityCard.css'

type CardProps = {
  sessions: readonly Opportunity[]
  now: Date
  organizers: ReadonlyMap<string, Organizer>
  skillNames: ReadonlyMap<string, string>
}

const statusLabels = {
  open: { en: 'Open / check eligibility', zh: '开放中／请核对资格', fr: 'Ouvert · vérifier les conditions' },
  registration_closed: { en: 'Registration closed', zh: '报名已截止', fr: 'Inscriptions closes' },
  ended: { en: 'Ended', zh: '活动已结束', fr: 'Terminé' },
  needs_review: { en: 'Needs reconfirmation', zh: '待重新核实', fr: 'À reconfirmer' },
  date_unknown: { en: 'Time to be confirmed', zh: '时间待确认', fr: 'Horaire à confirmer' },
} satisfies Record<OpportunityState, Record<Lang, string>>

const reviewLabels = {
  auto_candidate: { en: 'Automatic candidate', zh: '自动候选', fr: 'Candidature automatique' },
  human_approved: { en: 'Human approved', zh: '人工批准', fr: 'Validation humaine' },
  unknown: { en: 'Unknown', zh: '未知', fr: 'Inconnu' },
} satisfies Record<OpportunityReviewDecision | 'unknown', Record<Lang, string>>

const locales = { en: 'en-CA', zh: 'zh-CN', fr: 'fr-CA' }
const separators = { en: ': ', zh: '：', fr: ' : ' }

function opportunityDate(item: Opportunity, field: 'start' | 'end' | 'deadline', lang: Lang) {
  const precision = item[`${field}_precision`]
  const timestamp = item[`${field}_at`]
  if (precision === 'datetime' && timestamp && Number.isFinite(Date.parse(timestamp))) {
    try {
      return new Intl.DateTimeFormat(locales[lang], {
        dateStyle: 'medium', timeStyle: 'short', timeZone: item.timezone ?? 'UTC',
      }).format(new Date(timestamp))
    } catch {
      return displayDate(timestamp, lang, 'utc') + ' UTC'
    }
  }
  const day = item[`${field}_date`]
  return precision === 'date' && day ? displayDate(day, lang) : null
}

function LocationAndFormat({ item, lang }: { item: Opportunity; lang: Lang }) {
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const format = item.format === 'unknown'
    ? text('Participation format not stated', '参与方式未说明', 'Mode de participation non précisé')
    : labelFor(FORMAT_LABELS, item.format, lang)
  return <p>{item.location?.trim() && <>{text('Location', '地点', 'Lieu')}{separators[lang]}{item.location} · </>}{format}</p>
}

function Eligibility({ item, lang }: { item: Opportunity; lang: Lang }) {
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const level = item.beginner_level === 'unknown' ? null : labelFor(BEGINNER_LEVEL_LABELS, item.beginner_level, lang)
  return <p>
    {level && `${level} · `}
    {item.eligibility_note ?? text('Eligibility not stated. Confirm with the organizer.', '资格未说明，请向主办方确认。', 'Vérifiez les conditions de participation auprès de l’organisme.')}
  </p>
}

function OrganizerInfo({ organizer, lang }: { organizer: Organizer | undefined; lang: Lang }) {
  const name = organizer?.name.trim()
  if (!organizer || !name || name === organizer.organizer_id) return null
  const url = safeExternalUrl(organizer.profile_url)
  return <p>
    {{ en: 'Organizer', zh: '组织', fr: 'Organisme' }[lang]}{separators[lang]}
    {url ? <a href={url} target="_blank" rel="noreferrer">{name}</a> : name}
  </p>
}

function SessionDates({ item, deadline, lang, zone = true }: { item: Opportunity; deadline: string | null; lang: Lang; zone?: boolean }) {
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const start = opportunityDate(item, 'start', lang)
  const end = opportunityDate(item, 'end', lang)
  return <>
    {start && <p>{start === end ? text('Date', '活动日期', 'Date') : text('Start', '开始', 'Début')}{separators[lang]}{start}</p>}
    {end && end !== start && <p>{text('End', '结束', 'Fin')}{separators[lang]}{end}</p>}
    {deadline && <RegistrationDeadline deadline={deadline} lang={lang} />}
    {zone && (start || end || deadline) && item.timezone && <p className="note">{text('Time zone', '时区', 'Fuseau horaire')}{separators[lang]}{item.timezone}</p>}
  </>
}

function RegistrationDeadline({ deadline, lang }: { deadline: string; lang: Lang }) {
  return <p>
    {{ en: 'Registration deadline', zh: '报名截止', fr: 'Date limite d’inscription' }[lang]}
    {separators[lang]}{deadline}
  </p>
}

function SourceLinks({
  source, registration, lang,
}: { source: string | null; registration: string | null; lang: Lang }) {
  return <>
    {source && <a href={source} target="_blank" rel="noreferrer">
      {{ en: 'Original source', zh: '原帖来源', fr: 'Source originale' }[lang]}
    </a>}
    {registration && <a href={registration} target="_blank" rel="noreferrer">
      {{ en: 'Registration details', zh: '报名详情', fr: 'Détails de l’inscription' }[lang]}
    </a>}
  </>
}

function SessionActions({
  item, lang, source, registration, issue, calendarNoticeId,
}: {
  item: Opportunity
  lang: Lang
  source: string | null
  registration: string | null
  issue: string | null
  calendarNoticeId: string
}) {
  const [calendarFailed, setCalendarFailed] = useState(false)
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]

  function saveCalendar() {
    setCalendarFailed(false)
    try {
      downloadCalendar(item)
    } catch {
      setCalendarFailed(true)
    }
  }

  return <>
    <div className="op-actions">
      <SourceLinks source={source} registration={registration} lang={lang} />
      <FavoriteButton type="opportunity" id={item.opportunity_id} />
      <button type="button" disabled={issue !== null} aria-describedby={calendarNoticeId} onClick={saveCalendar}>
        {text('Download calendar (.ics)', '下载日历（.ics）', 'Télécharger le calendrier (.ics)')}
      </button>
    </div>
    {calendarFailed && <p role="alert" className="banner banner-warn">{text(
      'This event is no longer eligible for calendar export.',
      '该活动当前不满足日历导出条件。',
      'L’export de cet événement est désormais indisponible.',
    )}</p>}
  </>
}

export function OpportunityCard({ sessions, now, organizers, skillNames }: CardProps) {
  const { lang } = useLanguage()
  const { config } = useDataVersion()
  const calendarId = useId()
  const unavailableCalendarId = calendarId + '-unavailable'
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const first = sessions[0]
  if (!first) return null

  const entries = sessions.map(item => {
    const state = opportunityState(item, now)
    const issue = calendarIssue(item, now)
    const deadline = opportunityDate(item, 'deadline', lang)
    const source = safeExternalUrl(item.source_url)
    const registration = state === 'ended' || state === 'registration_closed' ? null : safeExternalUrl(item.registration_url)
    const reviewLabel = config.mode === 'integration'
      ? reviewLabels[config.opportunityReviews?.[item.opportunity_id] ?? 'unknown'][lang]
      : undefined
    return { item, state, issue, deadline, source, registration, reviewLabel }
  })

  const firstEntry = entries[0]
  const standalone = entries.length === 1
  const sharedTitle = sessions.every(item => item.title === first.title) ? first.title : null
  const titleDivider = ' — '
  const titlePrefix = first.title.split(titleDivider)[0]
  const commonTitle = titlePrefix && sessions.every(item => item.title.startsWith(titlePrefix + titleDivider))
    ? titlePrefix : null

  const sharedDescription = sessions.every(item => item.description === first.description)
  const sharedOrganizer = sessions.every(item => item.organizer_id === first.organizer_id)
  const sharedKind = sessions.every(item => item.kind === first.kind)
  const sharedState = entries.every(entry => entry.state === firstEntry.state)
  const sharedLocation = sessions.every(item => item.location === first.location && item.format === first.format)
  const sharedEligibility = sessions.every(item =>
    item.beginner_level === first.beginner_level && item.eligibility_note === first.eligibility_note)
  const sharedDeadline = !standalone && entries.every(entry =>
    entry.deadline === firstEntry.deadline && entry.item.timezone === first.timezone)
  const sharedSource = !standalone && entries.every(entry => entry.source === firstEntry.source) ? firstEntry.source : null
  const sharedRegistration = !standalone && entries.every(entry => entry.registration === firstEntry.registration)
    ? firstEntry.registration : null
  const heading = sharedTitle ?? commonTitle ?? text('Activity sessions', '活动场次', 'Séances de l’activité')
  const detailsLabel = text('Activity details and source', '活动详情与来源', 'Détails de l’activité et source')

  return <article className="panel catalog-card opportunity-card">
    {(sharedKind || sharedState) && <div className="chip-list">
      {sharedKind && <span className="chip">{labelFor(OPPORTUNITY_KIND_LABELS, first.kind, lang)}</span>}
      {sharedState && <span className="chip chip-muted">{statusLabels[firstEntry.state][lang]}</span>}
    </div>}
    <h2>{heading}</h2>
    {sharedDescription && first.description && <p className="op-summary">{first.description}</p>}
    {sharedOrganizer && <OrganizerInfo organizer={organizers.get(first.organizer_id)} lang={lang} />}
    {standalone && <SessionDates item={first} deadline={firstEntry.deadline} lang={lang} />}
    {sharedDeadline && firstEntry.deadline && <RegistrationDeadline deadline={[firstEntry.deadline, first.timezone].filter(Boolean).join(' · ')} lang={lang} />}
    {sharedLocation && <LocationAndFormat item={first} lang={lang} />}
    {sharedEligibility && <Eligibility item={first} lang={lang} />}
    <ReadMore label={detailsLabel} title={heading}>
      <div className="cf-content">
      {sharedDescription && first.description && <p className="op-full-text">{first.description}</p>}
      {sharedOrganizer && <OrganizerInfo organizer={organizers.get(first.organizer_id)} lang={lang} />}
      {entries.map(({ item, state, deadline, source, registration, reviewLabel }, index) =>
        <section className="op-session-info" key={item.opportunity_id}>
          {!standalone && <h3>{sharedTitle
            ? text(`Session ${index + 1}`, `第 ${index + 1} 场`, `Séance ${index + 1}`) : item.title}</h3>}
          <p><span className="chip chip-muted">{statusLabels[state][lang]}</span></p>
          {!sharedDescription && item.description && <p className="op-full-text">{item.description}</p>}
          {!sharedOrganizer && <OrganizerInfo organizer={organizers.get(item.organizer_id)} lang={lang} />}
          <SessionDates item={item} deadline={deadline} lang={lang} zone={false} />
          <LocationAndFormat item={item} lang={lang} />
          <Eligibility item={item} lang={lang} />
          <OpportunityDetails item={item} lang={lang} skillNames={skillNames} reviewLabel={reviewLabel} showHeading={false} />
          {(source || registration) && <div className="cf-links">
            <SourceLinks source={source} registration={registration} lang={lang} />
          </div>}
        </section>)}
      </div>
    </ReadMore>
    {(sharedSource || sharedRegistration) && <div className="op-actions">
      <SourceLinks source={sharedSource} registration={sharedRegistration} lang={lang} />
    </div>}
    {standalone ? <SessionActions item={first} lang={lang} source={firstEntry.source} registration={firstEntry.registration}
      issue={firstEntry.issue} calendarNoticeId={firstEntry.issue ? unavailableCalendarId : calendarId} />
      : <ul className="opportunity-sessions">
        {entries.map(({ item, state, issue, deadline, source, registration }, index) =>
          <li className="opportunity-session" key={item.opportunity_id}>
            <h3>{sharedTitle
              ? text(`Session ${index + 1}`, `第 ${index + 1} 场`, `Séance ${index + 1}`)
              : commonTitle ? item.title.slice(commonTitle.length + titleDivider.length) : item.title}</h3>
            {(!sharedKind || !sharedState) && <div className="chip-list">
              {!sharedKind && <span className="chip">{labelFor(OPPORTUNITY_KIND_LABELS, item.kind, lang)}</span>}
              {!sharedState && <span className="chip chip-muted">{statusLabels[state][lang]}</span>}
            </div>}
            {!sharedDescription && item.description && <p className="op-summary">{item.description}</p>}
            {!sharedOrganizer && <OrganizerInfo organizer={organizers.get(item.organizer_id)} lang={lang} />}
            <SessionDates item={item} deadline={sharedDeadline ? null : deadline} lang={lang} />
            {!sharedLocation && <LocationAndFormat item={item} lang={lang} />}
            {!sharedEligibility && <Eligibility item={item} lang={lang} />}
            <SessionActions item={item} lang={lang} source={sharedSource ? null : source} registration={sharedRegistration ? null : registration}
              issue={issue} calendarNoticeId={issue ? unavailableCalendarId : calendarId} />
          </li>,
        )}
      </ul>}
    {entries.some(entry => entry.issue === null) && <p id={calendarId} className="note">{text(
      'Downloaded calendars do not update when the organizer changes the event.',
      '主办方修改活动后，已下载的日历不会自动更新。',
      'Le calendrier téléchargé ne se met pas à jour si l’organisme modifie l’événement.',
    )}</p>}
    {entries.some(entry => entry.issue !== null) && <p id={unavailableCalendarId} className="note">{text(
      'Calendar export requires exact, reviewed start and end times and an event that has yet to end.',
      '导出日历需要已核实的精确开始与结束时间，且活动须尚未结束。',
      'L’export exige des heures de début et de fin vérifiées et une activité à venir ou en cours.',
    )}</p>}
  </article>
}
