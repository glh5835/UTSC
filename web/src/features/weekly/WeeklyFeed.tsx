import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { useDataVersion } from '../../data/DataVersionContext'
import { labelFor, type BilingualLabel } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import type { Lang } from '../../i18n/lang'
import { FilterSheet } from '../catalog/FilterSheet'
import { useMarketBundle } from '../market/useMarketBundle'
import { eventCopy } from './eventCopy'
import { eventEditions } from './eventEdition'
import { useEditionManifest } from './useEditionManifest'
import { AccountEventSession, type EventStore } from './accountEventStore'
import {
  EMPTY_EVENT_FILTER, eventUpdates, toggleEventTag, TOPIC_IDS, TOPIC_LABELS, TYPE_GROUPS, TYPE_LABELS,
  type EventFilter, type EventResults,
} from './eventUpdates'
import './events.css'

// Scoped to the mounted app. The account shell remounts on identity changes.
type WeeklyState = ReturnType<typeof useEventPreferences> & { editionSource: ReturnType<typeof useEditionManifest> }
const WeeklyContext = createContext<WeeklyState | null>(null)

export function WeeklySession({ children, userId = null, store }: { children: ReactNode; userId?: string | null; store?: EventStore }) {
  const preferences = useEventPreferences(userId, store)
  const editionSource = useEditionManifest()
  return <WeeklyContext.Provider value={{ ...preferences, editionSource }}>{children}</WeeklyContext.Provider>
}

export function WeeklySchedule() {
  const { t } = useLanguage()
  return <span className="weekly-schedule">
    <span>{t('weekly.monday')}</span>
    <span>{t('weekly.thursday')}</span>
  </span>
}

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

export function EventTags({ filter, facets, apply }: {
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

function useEventPreferences(userId: string | null, store?: EventStore) {
  const model = useMemo(() => new AccountEventSession(userId, store), [userId, store])
  const state = useSyncExternalStore(model.subscribe, model.snapshot, model.snapshot)
  useEffect(() => {
    model.start()
    if (!userId) return model.stop
    // Pull server truth on resume and while visible; no polling while backgrounded.
    const refresh = () => { if (!document.hidden) void model.refresh() }
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      model.stop(); window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [model, userId])
  return { userId, state, model, value: {
    filter: state.temporary ?? state.draft.filter ?? state.remote?.filter ?? EMPTY_EVENT_FILTER,
    notify: state.remote?.notify ?? false,
  }, change: model.change, retry: model.retry, unreadable: state.phase === 'unavailable', failed: state.failed }
}

export function useWeeklyAccount() {
  const preferences = useContext(WeeklyContext)
  if (!preferences) throw new Error('WeeklySession is required')
  return preferences
}

export function useWeeklyFeed(recentSeriesIds: readonly string[] = []) {
  const preferences = useContext(WeeklyContext)
  if (!preferences) throw new Error('useWeeklyFeed requires WeeklySession')
  const { filter } = preferences.value
  const { lang } = useLanguage()
  const { config } = useDataVersion()
  const { phase, reload, stale } = useMarketBundle(config.opportunitiesBundlePath ?? config.pathwaysBundlePath)
  const { editionSource } = preferences
  const { now, receiptStatus } = editionSource
  // A newer approved live deployment can contain cancellations or revisions.
  // Suppress weekly content instead of showing stale rows until deliberate reload.
  const manifest = receiptStatus === 'current' ? editionSource.manifest : null
  const bundle = phase.phase === 'ok' && phase.bundle.manifest.run_status !== 'failed' &&
    (config.mode !== 'published' || (config.opportunityReviews && !stale?.stale && phase.bundle.manifest.run_status === 'complete'))
    ? phase.bundle : null
  const allLive = useMemo(() => eventUpdates(bundle, EMPTY_EVENT_FILTER, now, config.opportunityReviews),
    [bundle, now, config.opportunityReviews])
  const allIssue = useMemo(() => eventEditions(allLive.groups, now, manifest, { selected: true }), [allLive, now, manifest])
  // Count and preview only current-edition verified eligible sessions.
  const editionBundle = useMemo(() => {
    if (!bundle || !manifest) return null
    const eligible = new Set(allIssue.groups.flatMap(group => group.map(item => item.id)))
    return { ...bundle, opportunities: bundle.opportunities.filter(item => eligible.has(item.opportunity_id)) }
  }, [bundle, manifest, allIssue])
  const { groups, total, facets } = useMemo(() => eventUpdates(editionBundle, filter, now, config.opportunityReviews),
    [editionBundle, filter, now, config.opportunityReviews])

  const selected = tagNames(filter, lang)
  const issue = useMemo(() => eventEditions(groups, now, manifest, { selected: selected.length > 0,
    recentSeriesIds }), [groups, now, manifest, selected.length, recentSeriesIds])
  const revision = JSON.stringify([issue.edition.id, filter.types, filter.topics, issue.groups.map(group => group.map(item => item.revisionKey))])
  return {
    ...preferences, filter, selected, revision, groups: issue.groups, total, facets, issue,
    excludedCount: allIssue.excludedCount,
    loading: receiptStatus !== 'outdated' && (phase.phase === 'loading' || editionSource.phase === 'loading' || receiptStatus === 'checking'),
    refreshNeeded: receiptStatus === 'outdated', refreshPage: editionSource.refreshPage,
    reload: () => { reload(); editionSource.reload() }, ready: !!editionBundle,
    preview: (draft: EventFilter) => {
      const preview = eventUpdates(editionBundle, draft, now, config.opportunityReviews)
      return { ...preview, groups: eventEditions(preview.groups, now, manifest, {
        selected: draft.types.length + draft.topics.length > 0, recentSeriesIds,
      }).groups }
    },
  }
}

export function WeeklyFilterSheet({ feed, title, apply, limit }: {
  feed: ReturnType<typeof useWeeklyFeed>
  title: string
  apply: (filter: EventFilter) => void
  limit?: number
}) {
  const { lang } = useLanguage()
  const copy = eventCopy[lang]
  return <FilterSheet title={title} value={feed.filter} reset={EMPTY_EVENT_FILTER} summary={feed.selected}
    count={draft => {
      const count = feed.preview(draft).groups.length
      return limit && !draft.types.length && !draft.topics.length ? Math.min(limit, count) : count
    }}
    action={(_, count) => feed.ready ? copy.show(count) : copy.apply}
    onApply={apply}>
    {(draft, update) => <EventTags filter={draft}
      facets={feed.ready ? feed.preview(draft).facets : undefined} apply={update} />}
  </FilterSheet>
}

export function tagNames(filter: EventFilter, lang: Lang) {
  return [
    ...filter.types.map(id => labelFor(TYPE_LABELS, id, lang)),
    ...filter.topics.map(id => labelFor(TOPIC_LABELS, id, lang)),
  ]
}
