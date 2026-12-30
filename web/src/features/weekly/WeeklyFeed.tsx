import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useDataVersion } from '../../data/DataVersionContext'
import { labelFor, type BilingualLabel } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import type { Lang } from '../../i18n/lang'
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
import './events.css'

// Scoped to the mounted app. The account shell remounts on identity changes.
const WeeklyContext = createContext<ReturnType<typeof useEventPreferences> | null>(null)

export function WeeklySession({ children, userId = null }: { children: ReactNode; userId?: string | null }) {
  const preferences = useEventPreferences(userId)
  return <WeeklyContext.Provider value={preferences}>{children}</WeeklyContext.Provider>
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
  const filter = unsaved.filter ?? stored?.filter ?? temporary
  const value = { filter, notify: stored?.notify ?? false }
  return { userId, value, change, unreadable: !stored, failed: Object.keys(unsaved).length > 0, retry }
}

export function useWeeklyFeed() {
  const preferences = useContext(WeeklyContext)
  if (!preferences) throw new Error('useWeeklyFeed requires WeeklySession')
  const { filter } = preferences.value
  const { lang } = useLanguage()
  const { config } = useDataVersion()
  const { phase, reload, stale } = useMarketBundle(config.opportunitiesBundlePath ?? config.pathwaysBundlePath)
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

  const selected = tagNames(filter, lang)
  return {
    ...preferences, filter, selected, revision, groups, total, facets,
    loading: phase.phase === 'loading', reload, ready: !!bundle,
    preview: (draft: EventFilter) => eventUpdates(bundle, draft, now, config.opportunityReviews),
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
