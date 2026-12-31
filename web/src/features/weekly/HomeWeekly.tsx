import { Link } from 'react-router-dom'
import { Icon } from '../../components/Pocket'
import { useResultMotion } from '../../components/useResultMotion'
import { useLanguage } from '../../i18n/LanguageContext'
import { eventCopy } from './eventCopy'
import { EMPTY_EVENT_FILTER, homeWeeklyGroups } from './eventUpdates'
import { EventRow } from './EventRow'
import { EventSyncStatus } from './EventSyncStatus'
import { useWeeklyFeed, WeeklyFilterSheet, WeeklySchedule } from './WeeklyFeed'

export function Weekly({ recentSeriesIds = [] }: { recentSeriesIds?: readonly string[] } = {}) {
  const { t, lang } = useLanguage()
  const copy = eventCopy[lang]
  const feed = useWeeklyFeed()
  const { ready, loading, selected, groups, total, revision, change } = feed
  const visible = homeWeeklyGroups(groups, feed.filter, recentSeriesIds)
  const results = useResultMotion<HTMLDivElement>(ready ? revision : null)

  return <section className="ov-weekly" aria-labelledby="home-weekly-title">
    <header className="weekly-top">
      <div className="weekly-heading">
        <h2 id="home-weekly-title"><Icon name="calendar" />{t('my.weekly')}</h2>
        <WeeklySchedule />
      </div>
      <div className="weekly-actions">
        <WeeklyFilterSheet feed={feed} title={t('weekly.filter')}
          countPreview={(groups, draft) => homeWeeklyGroups(groups, draft, recentSeriesIds).length}
          apply={filter => change({ filter })} />
      </div>
    </header>
    {selected.length > 0 && <div className="weekly-selection">
      <span>{selected.join(' · ')}</span>
      <span role="status">{ready && copy.matches(visible.length)}</span>
      <button type="button" className="event-clear" onClick={() => change({ filter: EMPTY_EVENT_FILTER })}>
        {copy.clear}
      </button>
    </div>}
    {feed.userId && <EventSyncStatus feed={feed} compact />}
    {loading && <p className="event-empty" role="status">{t('public.loading')}</p>}
    {!ready && !loading && <div className="event-empty" role="alert">
      <p>{copy.unavailable}</p><button type="button" onClick={feed.reload}>{t('sample.retry')}</button>
    </div>}
    <div className="weekly-rows" ref={results}>
      {ready && visible.map(group => <EventRow key={group[0].id} sessions={group} compact />)}
    </div>
    {ready && !visible.length && <p role="status" className="event-empty">{total ? copy.none : copy.empty}</p>}
    <Link className="event-explore" to="/weekly">{copy.full} <Icon name="next" /></Link>
  </section>
}
