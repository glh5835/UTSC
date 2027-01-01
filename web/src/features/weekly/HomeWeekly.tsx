import { Link } from 'react-router-dom'
import { Icon } from '../../components/Pocket'
import { useResultMotion } from '../../components/useResultMotion'
import { useLanguage } from '../../i18n/LanguageContext'
import { eventCopy } from './eventCopy'
import { EventRow } from './EventRow'
import { EventSyncStatus } from './EventSyncStatus'
import { useWeeklyFeed, WeeklySchedule } from './WeeklyFeed'

const locales = { en: 'en-CA', zh: 'zh-CN', fr: 'fr-CA' }

export function Weekly({ recentSeriesIds = [] }: { recentSeriesIds?: readonly string[] }) {
  const { t, lang } = useLanguage()
  const copy = eventCopy[lang]
  const feed = useWeeklyFeed(recentSeriesIds)
  const { ready, loading, selected, total, revision, issue } = feed
  const visible = issue.groups
  const results = useResultMotion<HTMLDivElement>(ready ? revision + issue.edition.start.toISOString() : null)
  const date = new Intl.DateTimeFormat(locales[lang], { dateStyle: 'medium', timeZone: 'America/Toronto' })

  return <section className="ov-weekly" aria-labelledby="home-weekly-title">
    <header className="weekly-top">
      <div className="weekly-heading">
        <h2 id="home-weekly-title"><Icon name="calendar" />{t('my.weekly')}</h2>
        <WeeklySchedule />
      </div>
    </header>
    <div className="weekly-selection">
      <span>{selected.length ? copy.homeSelected : copy.homeDefault}</span>
      <Link className="weekly-edit" to="/weekly"><Icon name="settings" />{t('weekly.filter')}</Link>
    </div>
    <p className="event-hint weekly-dates">
      <span>{copy.editionDate} {date.format(issue.edition.start)}</span>
      <span>{copy.nextEdition} {date.format(issue.edition.next)}</span>
    </p>
    {feed.userId && <EventSyncStatus feed={feed} compact />}
    {loading && <p className="event-empty" role="status">{t('public.loading')}</p>}
    {!ready && !loading && <div className="event-empty" role="alert">
      <p>{feed.refreshNeeded ? copy.refreshNeeded : copy.unavailable}</p>
      <button type="button" onClick={feed.refreshNeeded ? feed.refreshPage : feed.reload}>
        {feed.refreshNeeded ? copy.refreshPage : t('sample.retry')}
      </button>
    </div>}
    <div className="weekly-rows" ref={results}>
      {ready && visible.map(group => <EventRow key={group[0].id} sessions={group} compact />)}
    </div>
    {ready && !visible.length && <p role="status" className="event-empty">{total && selected.length ? copy.none : copy.empty}</p>}
    {ready && feed.excludedCount > 0 && <p className="event-hint">{copy.editionExcluded}</p>}
    <Link className="event-explore" to="/opportunities">{copy.editionHelp} <Icon name="next" /></Link>
  </section>
}
