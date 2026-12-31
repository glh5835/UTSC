import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, useCompact } from '../../components/Pocket'
import { useResultMotion } from '../../components/useResultMotion'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { EventSyncStatus } from './EventSyncStatus'
import { eventCopy } from './eventCopy'
import { EMPTY_EVENT_FILTER, type EventFilter } from './eventUpdates'
import { EventRow } from './EventRow'
import { EventTags, tagNames, useWeeklyFeed, WeeklyFilterSheet, WeeklySchedule } from './WeeklyFeed'

/** The account shell remounts this page on identity changes. Visitors can filter
 * the same activities without having an account or persisting any preferences. */
export function EventUpdatesPage({ guestTags = null, onSignIn }: {
  guestTags?: EventFilter | null
  onSignIn?: (tags: EventFilter | null) => void
}) {
  const { lang, t } = useLanguage()
  const copy = eventCopy[lang]
  usePageTitle(t('my.weekly'))
  const compact = useCompact()
  const feed = useWeeklyFeed()
  const { userId, filter, groups, total, facets, selected, revision, ready, loading, reload } = feed
  const { change } = feed
  const date = new Intl.DateTimeFormat({en:'en-CA',zh:'zh-CN',fr:'fr-CA'}[lang], { dateStyle:'medium',timeZone:'America/Toronto' })
  const canSave = !userId || (feed.state.phase === 'ready' && !feed.state.legacy && !feed.state.temporary)
  const { notify } = feed.value
  const [suggestion, setSuggestion] = useState(userId ? guestTags : null)
  const results = useResultMotion<HTMLDivElement>(ready ? revision : null)
  function apply(next: EventFilter) {
    setSuggestion(null)
    change({ filter: next })
  }
  const reset = () => apply(EMPTY_EVENT_FILTER)
  return <div className="event-page">
    <header className="event-header">
      <h1>{t('my.weekly')} <WeeklySchedule /></h1>
      <p>{copy.intro}</p>
      <p>{copy.editionDate} {date.format(feed.issue.edition.start)} · {copy.nextEdition} {date.format(feed.issue.edition.next)}</p>
      {ready && feed.excludedCount > 0 && <p>{copy.editionExcluded}</p>}
    </header>
    {suggestion && canSave && <div className="event-suggestion">
      <p><strong>{copy.visitorChoices}</strong> · {tagNames(suggestion, lang).join(' · ')}</p>
      <button type="button" onClick={() => apply(suggestion)}>{copy.useTags}</button>
      <button type="button" className="event-clear" onClick={() => setSuggestion(null)}>{copy.keepTags}</button>
    </div>}
    <div className="event-layout">
      <section className="event-filters" aria-label={t('weekly.filter')}>
        {!compact && <div className="event-inline">
          <div className="event-toolbar">
            <h2>{t('weekly.filter')}</h2>
            <button type="button" className="event-clear" onClick={reset} disabled={!selected.length}>{copy.clear}</button>
          </div>
          <EventTags filter={filter} facets={ready ? facets : undefined} apply={apply} />
        </div>}
        <WeeklyFilterSheet feed={feed} title={copy.filterTitle} apply={apply} />
        <div className="event-settings">
          {userId && canSave ? <>
            <label className="event-notify">
              <input type="checkbox" role="switch" disabled={feed.state.saving} checked={notify} onChange={event => change({ notify: event.target.checked })} />
              <strong>{copy.reminder}</strong>
            </label>
          </> : !userId && <p>{copy.guest} {onSignIn && <Link to="/account" state={{ fromWeekly: true }}
            onClick={event => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
                onSignIn(selected.length ? filter : null)
              }
            }}>{copy.signIn}</Link>}</p>}
          <EventSyncStatus feed={feed} />
        </div>
      </section>
      <section className="event-list" aria-labelledby="event-list-title">
        <div className="event-toolbar">
          <h2 id="event-list-title">{copy.upcoming}</h2>
          <span role="status">{ready ? copy.matches(groups.length) : loading ? t('public.loading') : null}</span>
        </div>
        {!ready && !loading && <div className="event-empty" role="alert">
          <p>{feed.refreshNeeded ? copy.refreshNeeded : copy.unavailable}</p>
          <button type="button" onClick={feed.refreshNeeded ? feed.refreshPage : reload}>
            {feed.refreshNeeded ? copy.refreshPage : t('sample.retry')}
          </button>
        </div>}
        <div ref={results} className="event-results">
          {ready && (groups.length > 0
            ? groups.map(group => <EventRow key={group[0].id} sessions={group} />)
            : <div className="event-empty">
              <Icon name="calendar" /><p>{total ? copy.none : copy.empty}</p>
              {total > 0 && <button type="button" className="event-clear" onClick={reset}>{copy.clear}</button>}
            </div>)}
        </div>
        <Link className="event-explore" to="/opportunities">{copy.editionHelp}<Icon name="next" /></Link>
      </section>
    </div>
  </div>
}
