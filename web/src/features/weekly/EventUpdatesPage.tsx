import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, useCompact } from '../../components/Pocket'
import { useResultMotion } from '../../components/useResultMotion'
import { useDataVersion } from '../../data/DataVersionContext'
import { labelFor, type BilingualLabel } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import type { Lang } from '../../i18n/lang'
import { usePageTitle } from '../../usePageTitle'
import { FilterSheet } from '../catalog/FilterSheet'
import { useMarketBundle } from '../market/useMarketBundle'
import { eventCopy } from './eventCopy'
import {
  defaultPreferences, eventKey, readEventPreferences, saveEventPreference, type EventPreferences,
} from './eventPreferences'
import {
  EMPTY_EVENT_FILTER, eventUpdates, toggleEventTag, TOPIC_IDS, TOPIC_LABELS, TYPE_GROUPS, TYPE_LABELS,
  type EventFilter, type EventResults,
} from './eventUpdates'
import { EventRow } from './EventRow'
import './events.css'

function TagGroup({ title, options, labels, selected, counts, toggle }: {
  title: string
  options: readonly string[]
  labels: Record<string, BilingualLabel>
  selected: string[]
  counts?: Record<string, number>
  toggle: (id: string) => void
}) {
  const { lang } = useLanguage()
  return <fieldset className="event-tag-group">
    <legend>{title} <span>{eventCopy[lang].multiple}</span></legend>
    <div>
      {options.map(id => <button type="button" className="event-tag" key={id}
        aria-pressed={selected.includes(id)} onClick={() => toggle(id)}>
        <span className="event-tag__box" aria-hidden="true">
          <svg className="event-tag__check" viewBox="0 0 16 16" fill="none">
            <path d="m3 8 3 3 7-7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"/>
          </svg>
        </span>
        <span>{labelFor(labels, id, lang)}</span>
        {counts && <span className="event-tag__count">{counts[id] ?? 0}</span>}
      </button>)}
    </div>
  </fieldset>
}

function EventTags({ filter, facets, apply }: {
  filter: EventFilter; facets?: EventResults['facets']; apply: (next: EventFilter) => void
}) {
  const { lang } = useLanguage()
  const copy = eventCopy[lang]
  return <div className="event-choices">
    <p className="event-hint">{copy.filterHint}</p>
    <TagGroup title={copy.types} labels={TYPE_LABELS} options={TYPE_GROUPS} selected={filter.types}
      counts={facets?.types} toggle={id => apply(toggleEventTag(filter, 'types', id))} />
    <TagGroup title={copy.topics} labels={TOPIC_LABELS} options={TOPIC_IDS} selected={filter.topics}
      counts={facets?.topics} toggle={id => apply(toggleEventTag(filter, 'topics', id))} />
  </div>
}

type Change = { filter: EventFilter } | { notify: boolean }

function useEventPreferences(userId: string | null) {
  const read = () => userId ? readEventPreferences(userId) : defaultPreferences
  const [stored, setStored] = useState(read)
  const [unsaved, setUnsaved] = useState<Partial<EventPreferences>>({})
  const [temporary, setTemporary] = useState(EMPTY_EVENT_FILTER)

  useEffect(() => {
    if (!userId) return
    const keys = [eventKey(userId, 'filter'), eventKey(userId, 'notify')]
    function sync({ key }: StorageEvent) {
      if (key !== null && !keys.includes(key)) return
      setStored(read())
      setUnsaved(current => {
        if (key === null) return {}
        const next = { ...current }
        delete next[key === keys[0] ? 'filter' : 'notify']
        return next
      })
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [userId])

  function change(next: Change) {
    if (!stored) {
      if ('filter' in next) setTemporary(next.filter)
      return
    }
    if (userId && !saveEventPreference(userId, next)) {
      setUnsaved(current => ({ ...current, ...next }))
      return
    }
    setStored(current => current && { ...current, ...next })
    setUnsaved(current => {
      const rest = { ...current }
      delete rest['filter' in next ? 'filter' : 'notify']
      return rest
    })
  }
  function retry() {
    if (!stored) return setStored(read())
    if (unsaved.filter) change({ filter: unsaved.filter })
    if (unsaved.notify !== undefined) change({ notify: unsaved.notify })
  }
  // Tags still filter locally on a quota error. Only reflect a reminder change
  // as saved once we know it can be applied on the next sign-in.
  const value = { filter: unsaved.filter ?? stored?.filter ?? temporary, notify: stored?.notify ?? false }
  return { value, change, unreadable: !stored, failed: Object.keys(unsaved).length > 0, retry }
}

/** The account shell remounts this page on identity changes. Visitors can filter
 * the same activities without having an account or persisting any preferences. */
export function EventUpdatesPage({ userId = null, guestTags = null, onSignIn }: {
  userId?: string | null
  guestTags?: EventFilter | null
  onSignIn?: (tags: EventFilter | null) => void
}) {
  const { lang, t } = useLanguage()
  const copy = eventCopy[lang]
  usePageTitle(t('my.weekly'))
  const compact = useCompact()
  const { config } = useDataVersion()
  const { phase, reload, stale } = useMarketBundle(config.opportunitiesBundlePath ?? config.pathwaysBundlePath)
  const { value: { filter, notify }, change, unreadable, failed, retry } = useEventPreferences(userId)
  const [suggestion, setSuggestion] = useState(userId ? guestTags : null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(id)
  }, [])
  const bundle = phase.phase === 'ok' && phase.bundle.manifest.run_status !== 'failed' &&
    (config.mode !== 'published' || (config.opportunityReviews && !stale?.stale && phase.bundle.manifest.run_status === 'complete'))
    ? phase.bundle : null
  const { groups, total, facets } = useMemo(() => eventUpdates(bundle, filter, now, config.opportunityReviews),
    [bundle, filter, now, config.opportunityReviews])
  const revision = JSON.stringify([filter.types, filter.topics, groups.map(group => group.map(item => item.revisionKey))])
  const results = useResultMotion<HTMLDivElement>(bundle ? revision : null)
  const selected = tagNames(filter, lang)
  function apply(next: EventFilter) {
    setSuggestion(null)
    change({ filter: next })
  }
  const reset = () => apply(EMPTY_EVENT_FILTER)
  return <div className="event-page">
    <header className="event-header">
      <h1>{t('my.weekly')} <span className="event-soon">{t('weekly.soon')}</span></h1>
      <p>{copy.intro}</p>
    </header>
    {suggestion && !unreadable && <div className="event-suggestion">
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
          <EventTags filter={filter} facets={bundle ? facets : undefined} apply={apply} />
        </div>}
        <FilterSheet title={copy.filterTitle} value={filter} reset={EMPTY_EVENT_FILTER} summary={selected}
          count={draft => eventUpdates(bundle, draft, now, config.opportunityReviews).groups.length}
          onApply={apply}>
          {(draft, update) => <EventTags filter={draft}
            facets={bundle ? eventUpdates(bundle, draft, now, config.opportunityReviews).facets : undefined}
            apply={update} />}
        </FilterSheet>
        <div className="event-settings">
          {userId && !unreadable ? <>
            <label className="event-notify">
              <input type="checkbox" role="switch" checked={notify} onChange={event => change({ notify: event.target.checked })} />
              <strong>{copy.reminder}</strong>
            </label>
            {!failed && <p>{copy.local}</p>}
          </> : !userId && <p>{copy.guest} {onSignIn && <Link to="/account" state={{ fromWeekly: true }}
            onClick={event => {
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
                onSignIn(selected.length ? filter : null)
              }
            }}>{copy.signIn}</Link>}</p>}
          {(unreadable || failed) && <div role="alert">
            {unreadable ? copy.readError : copy.saveError} <button type="button" onClick={retry}>{t('sample.retry')}</button>
          </div>}
        </div>
      </section>
      <section className="event-list" aria-labelledby="event-list-title">
        <div className="event-toolbar">
          <h2 id="event-list-title">{copy.upcoming}</h2>
          <span role="status">{bundle ? copy.matches(groups.length) : phase.phase === 'loading' ? t('public.loading') : null}</span>
        </div>
        {!bundle && phase.phase !== 'loading' && <div className="event-empty" role="alert">
          <p>{copy.unavailable}</p><button type="button" onClick={reload}>{t('sample.retry')}</button>
        </div>}
        <div ref={results} className="event-results">
          {bundle && (groups.length > 0
            ? groups.map(group => <EventRow key={group[0].id} sessions={group} />)
            : <div className="event-empty">
              <Icon name="calendar" /><p>{total ? copy.none : copy.empty}</p>
              {total > 0 && <button type="button" className="event-clear" onClick={reset}>{copy.clear}</button>}
            </div>)}
        </div>
        <Link className="event-explore" to="/opportunities">{copy.all}<Icon name="next" /></Link>
      </section>
    </div>
  </div>
}

function tagNames(filter: EventFilter, lang: Lang) {
  return [
    ...filter.types.map(id => labelFor(TYPE_LABELS, id, lang)),
    ...filter.topics.map(id => labelFor(TOPIC_LABELS, id, lang)),
  ]
}
