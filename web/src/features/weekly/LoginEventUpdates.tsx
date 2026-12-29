import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Surface } from '../../components/Surface'
import { useDataVersion } from '../../data/DataVersionContext'
import { useLanguage } from '../../i18n/LanguageContext'
import { useMarketBundle } from '../market/useMarketBundle'
import { eventCopy } from './eventCopy'
import { acknowledgeEvents, eventKey, pendingEvents, readEventPreferences } from './eventPreferences'
import { eventUpdates, type EventUpdate } from './eventUpdates'
import { EventRow } from './EventRow'

/** Mounted once per signed-in identity, including restored sessions. Do not
 * interrupt an account callback, a plan handover, or a subsequent navigation. */
export function LoginEventUpdates({ userId, skip = false }: { userId: string; skip?: boolean }) {
  const location = useLocation()
  // Direct hash navigations can share the router's default key.
  const route = JSON.stringify([location.key, location.pathname, location.search, location.hash])
  const [entry] = useState(() => {
    const path = location.pathname.replace(/\/+$/, '')
    if (skip || location.state?.fromPlanner || location.state?.fromWeekly ||
      ['/planner', '/weekly', '/me/email', '/digest'].includes(path)) return null
    return readEventPreferences(userId)?.notify ? route : null
  })
  const [finished, setFinished] = useState(false)
  const finish = useCallback(() => setFinished(true), [])
  useEffect(() => {
    if (skip || route !== entry) setFinished(true)
  }, [entry, route, skip])
  if (finished || skip || route !== entry) return null
  return <PendingNotice userId={userId} finish={finish} />
}

function PendingNotice({ userId, finish }: { userId: string; finish: () => void }) {
  const { lang } = useLanguage()
  const copy = eventCopy[lang]
  const { config } = useDataVersion()
  const { phase, stale } = useMarketBundle(config.opportunitiesBundlePath ?? config.pathwaysBundlePath)
  const [updates, setUpdates] = useState<EventUpdate[][]>([])
  useEffect(() => {
    if (phase.phase === 'loading') return
    if (phase.phase !== 'ok' || stale?.stale || phase.bundle.manifest.run_status !== 'complete') {
      finish()
      return
    }
    const bundle = phase.bundle
    function present() {
      if (document.hidden) return
      const preferences = readEventPreferences(userId)
      if (!preferences?.notify || document.querySelector('dialog[open]:not(.event-notice)')) return finish()
      const { groups } = eventUpdates(bundle, preferences.filter, new Date(), config.opportunityReviews)
      const pending = pendingEvents(userId, groups)
      if (!pending.length) return finish()
      setUpdates(pending)
    }
    function sync(event: StorageEvent) {
      if (event.key === null || event.key === eventKey(userId, 'announced') ||
        event.key === eventKey(userId, 'notify') || event.key === eventKey(userId, 'filter')) present()
    }
    present()
    window.addEventListener('storage', sync)
    document.addEventListener('visibilitychange', present)
    return () => {
      window.removeEventListener('storage', sync)
      document.removeEventListener('visibilitychange', present)
    }
  }, [phase, stale, userId, config.opportunityReviews, finish])

  if (!updates.length) return null
  function dismiss() {
    acknowledgeEvents(userId, updates)
    finish()
  }
  return <Surface title={copy.newTitle} subtitle={copy.newCount(updates.length)}
    kind="confirm" className="event-notice" onDismiss={dismiss}
    footer={<div className="event-notice-actions">
      <button type="button" className="event-clear" onClick={dismiss}>{copy.dismiss}</button>
      <Link to="/weekly" replace onClick={dismiss} className="button">{copy.openAll}</Link>
    </div>}>
    {updates.slice(0, 3).map(group => <EventRow key={group[0].id} sessions={group} compact />)}
    {updates.length > 3 && <details className="event-notice-rest">
      <summary>{copy.moreUpdates(updates.length - 3)}</summary>
      {updates.slice(3).map(group => <EventRow key={group[0].id} sessions={group} compact />)}
    </details>}
  </Surface>
}
