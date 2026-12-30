import { labelFor } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import type { Lang } from '../../i18n/lang'
import { eventCopy } from './eventCopy'
import { isNoticeDeadlineSoon, TOPIC_LABELS, TYPE_LABELS, type EventUpdate } from './eventUpdates'

const locale = { en: 'en-CA', zh: 'zh-CN', fr: 'fr-CA' }

function eventTime(value: string, zone: string | null, lang: Lang, end?: string | null): string {
  const timed = value.includes('T')
  const time = new Intl.DateTimeFormat(locale[lang], timed ? {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZone: zone ?? 'UTC', timeZoneName: 'short',
  } : { dateStyle: 'medium', timeZone: 'UTC' })
  const start = new Date(value)
  if (!end || end === value || Date.parse(end) < start.getTime()) return time.format(start)
  if (timed === end.includes('T') && time.formatRange) return time.formatRange(start, new Date(end))
  return time.format(start) + ' – ' + eventTime(end, zone, lang)
}

function EventSession({ item, compact, notice }: { item: EventUpdate; compact: boolean; notice: boolean }) {
  const { lang } = useLanguage()
  const copy = eventCopy[lang]
  const timeZone = item.start.includes('T') ? item.timezone ?? 'UTC' : 'UTC'
  const date = new Date(item.start)
  const tags = [...item.types.map(id => TYPE_LABELS[id][lang]), ...item.topics.map(id => labelFor(TOPIC_LABELS, id, lang))]
  const link = item.registrationUrl ?? item.sourceUrl
  return <div className="event-session">
    <div className="event-date" aria-hidden="true">
      <span>{date.toLocaleDateString(locale[lang], { timeZone, month: 'short' })}</span>
      <strong>{date.toLocaleDateString(locale[lang], { timeZone, day: 'numeric' })}</strong>
    </div>
    <div className="event-body">
      <h3><a href={item.sourceUrl} target="_blank" rel="noreferrer">{item.title}</a></h3>
      <p><span>{eventTime(item.start, item.timezone, lang, item.end)}</span>
        {!compact && item.location && ' · ' + item.location}</p>
      {!compact && item.organizer && <p>{item.organizer}</p>}
      {item.eligibility && <p className="event-eligibility">{copy.eligibility} · {item.eligibility}</p>}
      {item.deadline && <p className="event-deadline">{notice && isNoticeDeadlineSoon(item) && <strong>{copy.soon} · </strong>}{copy.deadline} · <time dateTime={item.deadline}>
        {eventTime(item.deadline, item.timezone, lang)}</time></p>}
      {!compact && tags.length > 0 && <div className="event-tags">
        {tags.map(tag => <span key={tag}>{tag}</span>)}
      </div>}
      <div className="event-links">
        <a href={link} target="_blank" rel="noreferrer">{item.registrationUrl ? copy.register : copy.source}
          <span aria-hidden="true"> ↗</span></a>
        {item.registrationUrl && link !== item.sourceUrl &&
          <a href={item.sourceUrl} target="_blank" rel="noreferrer">{copy.source}<span aria-hidden="true"> ↗</span></a>}
      </div>
    </div>
  </div>
}

export function EventRow({ sessions, compact = false, notice = false }: { sessions: EventUpdate[]; compact?: boolean; notice?: boolean }) {
  const { lang } = useLanguage()
  const [first, ...rest] = sessions
  return <article className="event-row">
    <EventSession item={first} compact={compact} notice={notice} />
    {rest.length > 0 && <details className="event-sessions">
      <summary>{eventCopy[lang].sessions(rest.length)}</summary>
      {rest.map(item => <EventSession key={item.id} item={item} compact={compact} notice={notice} />)}
    </details>}
  </article>
}
