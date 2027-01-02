import { useId, useState, type ReactNode } from 'react'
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
import { closestSession, opportunityState, type OpportunityState } from './criteria'
import { opportunityEligibilityNote, organizerDisplayName } from './opportunityCopy'
import { OpportunityDetails } from './OpportunityDetails'
import './opportunityCard.css'

type CardProps = {
  sessions: readonly Opportunity[]
  now: Date
  organizers: ReadonlyMap<string, Organizer>
  skillNames: ReadonlyMap<string, string>
  showFavorite?: boolean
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

const calendarLabels = {
  available: {
    en: 'Downloaded calendars do not update when the organizer changes the event.',
    zh: '主办方修改活动后，已下载的日历不会自动更新。',
    fr: 'Le calendrier téléchargé ne se met pas à jour si l’organisme modifie l’événement.',
  },
  unavailable: {
    en: 'Calendar export requires exact, reviewed start and end times and an event that has yet to end.',
    zh: '导出日历需要已核实的精确开始与结束时间，且活动须尚未结束。',
    fr: 'L’export exige des heures de début et de fin vérifiées et une activité à venir ou en cours.',
  },
}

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

function LocationAndFormat({ item, organizer, lang }: { item: Opportunity; organizer?: Organizer; lang: Lang }) {
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const format = item.format === 'unknown'
    ? text('Participation format not stated', '参与方式未说明', 'Mode de participation non précisé')
    : labelFor(FORMAT_LABELS, item.format, lang)
  const organizerName = organizerDisplayName(item.organizer_id, organizer?.name)
  const organizerUrl = safeExternalUrl(organizer?.profile_url ?? null)
  return <p className="opportunity-location">
    <span>{item.location?.trim() && <>{text('Location', '地点', 'Lieu')}{separators[lang]}{item.location} · </>}{format}</span>
    {organizerName && <span>
      {text('Organizer', '组织', 'Organisme')}{separators[lang]}
      {organizerUrl ? <a href={organizerUrl} target="_blank" rel="noreferrer">{organizerName}</a> : organizerName}
    </span>}
  </p>
}

function Eligibility({ item, lang }: { item: Opportunity; lang: Lang }) {
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const level = item.beginner_level === 'unknown' ? null : labelFor(BEGINNER_LEVEL_LABELS, item.beginner_level, lang)
  return <p>
    {level && `${level} · `}
    {opportunityEligibilityNote(item) ?? text('Eligibility not stated. Confirm with the organizer.', '资格未说明，请向主办方确认。', 'Vérifiez les conditions de participation auprès de l’organisme.')}
  </p>
}

function SessionDates({ item, deadline, lang, preview = false }: { item: Opportunity; deadline: string | null; lang: Lang; preview?: boolean }) {
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const start = opportunityDate(item, 'start', lang)
  const end = opportunityDate(item, 'end', lang)
  if (!start && !end && !deadline) return null
  return <div className="opportunity-dates">
    {start && <p>{start === end ? text('Date', '活动日期', 'Date') : text('Start', '开始', 'Début')}{separators[lang]}{start}</p>}
    {end && end !== start && <p>{text('End', '结束', 'Fin')}{separators[lang]}{end}</p>}
    {deadline && <p><strong>{text('Registration deadline', '报名截止', 'Date limite d’inscription')}{separators[lang]}</strong>{deadline}</p>}
    {preview && item.timezone && [item.start_precision, item.end_precision, item.deadline_precision].includes('datetime') &&
      <p className="note">{text('Time zone', '时区', 'Fuseau horaire')}{separators[lang]}{item.timezone}</p>}
  </div>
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
  item, lang, source, registration, issue, calendarNoticeId, showFavorite, children,
}: {
  item: Opportunity
  lang: Lang
  source: string | null
  registration: string | null
  issue: string | null
  calendarNoticeId: string
  showFavorite: boolean
  children: ReactNode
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
      {children}
      <SourceLinks source={source} registration={registration} lang={lang} />
      {showFavorite && <FavoriteButton type="opportunity" id={item.opportunity_id} />}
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

export function OpportunityCard({ sessions, now, organizers, skillNames, showFavorite = true }: CardProps) {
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
  const sharedTitle = sessions.every(item => item.title === first.title) ? first.title : null
  const titleDivider = ' — '
  const titlePrefix = first.title.split(titleDivider)[0]
  const commonTitle = titlePrefix && sessions.every(item => item.title.startsWith(titlePrefix + titleDivider))
    ? titlePrefix : null
  const heading = sharedTitle ?? commonTitle ?? text('Activity sessions', '活动场次', 'Séances de l’activité')
  const detailsLabel = text('Activity details and source', '活动详情与来源', 'Détails de l’activité et source')

  function sessionTitle(item: Opportunity, index: number) {
    if (sharedTitle) return text(`Session ${index + 1}`, `第 ${index + 1} 场`, `Séance ${index + 1}`)
    return commonTitle ? item.title.slice(commonTitle.length + titleDivider.length) : item.title
  }

  function status({ item, state }: typeof firstEntry) {
    return <div className="chip-list">
      <span className="chip">{labelFor(OPPORTUNITY_KIND_LABELS, item.kind, lang)}</span>
      <span className="chip chip-muted">{statusLabels[state][lang]}</span>
    </div>
  }

  function facts({ item, deadline }: typeof firstEntry) {
    return <div className="opportunity-facts">
      <SessionDates item={item} deadline={deadline} lang={lang} preview />
      <LocationAndFormat item={item} organizer={organizers.get(item.organizer_id)} lang={lang} />
      <Eligibility item={item} lang={lang} />
    </div>
  }

  function details({ item, deadline, source, registration, reviewLabel, issue }: typeof firstEntry) {
    return <ReadMore label={detailsLabel} title={item.title}>
      <div className="cf-content">
        {item.description && <p className="op-full-text">{item.description}</p>}
        <SessionDates item={item} deadline={deadline} lang={lang} />
        <LocationAndFormat item={item} organizer={organizers.get(item.organizer_id)} lang={lang} />
        <Eligibility item={item} lang={lang} />
        <OpportunityDetails item={item} lang={lang} skillNames={skillNames} reviewLabel={reviewLabel} showHeading={false} />
        <p className="note">{calendarLabels[issue ? 'unavailable' : 'available'][lang]}</p>
        {(source || registration) && <div className="cf-links">
          <SourceLinks source={source} registration={registration} lang={lang} />
        </div>}
      </div>
    </ReadMore>
  }

  function actions(entry: typeof firstEntry) {
    const { item, source, registration, issue } = entry
    return <SessionActions item={item} lang={lang} source={source} registration={registration}
      issue={issue} calendarNoticeId={issue ? unavailableCalendarId : calendarId} showFavorite={showFavorite}>
      {details(entry)}
    </SessionActions>
  }

  const standalone = entries.length === 1
  const previewIndex = standalone ? 0 : Math.max(0, sessions.indexOf(closestSession(sessions, now) ?? first))
  const preview = entries[previewIndex]

  return <article className="panel catalog-card opportunity-card">
    {status(preview)}
    <h2>{heading}</h2>
    {standalone ? <>
      {facts(firstEntry)}
      {actions(firstEntry)}
    </> : <>
      <div className="opportunity-next-session">
        <p><strong>{text('Nearest session', '最近场次', 'Séance la plus proche')}</strong>
          {separators[lang]}{sessionTitle(preview.item, previewIndex)}</p>
        {facts(preview)}
      </div>
      <details className="opportunity-session-disclosure">
        <summary>
          <span className="opportunity-sessions-expand">{text(
            `Show all ${entries.length} sessions`, `展开全部 ${entries.length} 场`, `Afficher les ${entries.length} séances`,
          )}</span>
          <span className="opportunity-sessions-collapse">{text('Hide sessions', '收起场次', 'Masquer les séances')}</span>
        </summary>
        <ul className="opportunity-sessions">
          {entries.map((entry, index) => <li className="opportunity-session" key={entry.item.opportunity_id}>
            <h3>{sessionTitle(entry.item, index)}</h3>
            {status(entry)}
            {facts(entry)}
            {actions(entry)}
          </li>)}
        </ul>
      </details>
    </>}
    <span id={calendarId} hidden>{calendarLabels.available[lang]}</span>
    <span id={unavailableCalendarId} hidden>{calendarLabels.unavailable[lang]}</span>
  </article>
}
