import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Surface } from '../../components/Surface'
import { useDataVersion } from '../../data/DataVersionContext'
import { useLanguage } from '../../i18n/LanguageContext'
import { useMarketBundle } from '../market/useMarketBundle'
import { eventCopy } from './eventCopy'
import { editionNoticeGroups } from './eventEdition'
import { eventSyncCopy } from './eventSyncCopy'
import { eventUpdates, sortNoticeGroups, type EventUpdate } from './eventUpdates'
import { EventRow } from './EventRow'
import { useWeeklyAccount } from './WeeklyFeed'

export function LoginEventUpdates({ userId, skip = false }: { userId: string; skip?: boolean }) {
  const location = useLocation()
  const route = JSON.stringify([location.key, location.pathname, location.search, location.hash])
  const [entry] = useState(() => {
    const path = location.pathname.replace(/\/+$/, '')
    if (skip || location.state?.fromPlanner || location.state?.fromWeekly ||
      ['/planner', '/weekly', '/me/email', '/digest'].includes(path)) return null
    return route
  })
  const [finished, setFinished] = useState(false)
  const finish = useCallback(() => setFinished(true), [])
  useEffect(() => { if (skip || route !== entry) finish() }, [entry, route, skip, finish])
  if (finished || skip || route !== entry) return null
  return <ArmedNotice userId={userId} finish={finish} />
}

function ArmedNotice({ userId, finish }: { userId: string; finish: () => void }) {
  const { state, userId: owner } = useWeeklyAccount()
  const { remote, phase, legacy, temporary } = state
  const suppressed = phase === 'unavailable' || !!legacy || !!temporary || !!(remote && !remote.notify)
  useEffect(() => { if (suppressed) finish() }, [suppressed, finish])
  if (owner !== userId || suppressed || !remote) return null
  return <PendingNotice finish={finish} />
}

function PendingNotice({ finish }: { finish: () => void }) {
  const { lang } = useLanguage()
  const copy = eventCopy[lang], sync = eventSyncCopy[lang]
  const navigate = useNavigate()
  const { state, model, editionSource } = useWeeklyAccount()
  const [entryEdition] = useState(editionSource.id)
  const { config } = useDataVersion()
  const { phase, stale } = useMarketBundle(config.opportunitiesBundlePath ?? config.pathwaysBundlePath)
  const [updates, setUpdates] = useState<EventUpdate[][]>([])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef(false), mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    if (pending.current) return
    if (editionSource.id !== entryEdition) { setUpdates([]); return finish() }
    if (phase.phase === 'loading' || editionSource.phase === 'loading' || editionSource.phase === 'waiting' || editionSource.receiptStatus === 'checking' || document.hidden) {
      setUpdates([]); return
    }
    if (phase.phase !== 'ok' || stale?.stale || phase.bundle.manifest.run_status !== 'complete' ||
      !config.opportunityReviews || editionSource.phase !== 'ok' || !editionSource.manifest || editionSource.receiptStatus !== 'current' ||
      !state.remote?.notify || state.failed || document.querySelector('dialog[open]:not(.event-notice)')) return finish()
    if (state.saving) return
    const now = editionSource.now
    const { groups } = eventUpdates(phase.bundle, state.remote.filter, now, config.opportunityReviews)
    const remaining = editionNoticeGroups(groups, now, editionSource.manifest, state.remote.seen)
    if (!remaining.length) { setUpdates([]); return finish() }
    setUpdates(sortNoticeGroups(remaining, now))
  }, [phase, stale, state.remote, state.failed, state.saving, config.opportunityReviews, editionSource.id,
      editionSource.phase, editionSource.receiptStatus, editionSource.manifest, editionSource.now, entryEdition, finish])
  async function confirm(open: boolean) {
    if (pending.current) return
    pending.current = true; setBusy(true); setFailed(false)
    const ok = await model.acknowledge(updates.flatMap(g => g.map(e => e.revisionKey)))
    if (!mounted.current) return
    pending.current = false; setBusy(false)
    if (!ok) { setFailed(true); return }
    if (open) navigate('/weekly', { replace: true })
    finish()
  }
  if (!updates.length || editionSource.id !== entryEdition || editionSource.phase !== 'ok' || editionSource.receiptStatus !== 'current') return null
  return <Surface title={copy.newTitle} subtitle={copy.newCount(updates.length)}
    kind="confirm" className="event-notice" onDismiss={() => { void confirm(false) }} dismissible={!busy}
    footer={<div><p>{copy.confirmBatchHint}</p>
      {busy && <p role="status">{sync.ready}</p>}
      {failed && <p role="alert">{sync.ackError} <button type="button" onClick={finish}>{sync.leave}</button></p>}
      <div className="event-notice-actions">
        <button type="button" className="event-clear" disabled={busy} onClick={() => { void confirm(false) }}>
          {failed ? sync.retryAck : copy.dismiss}</button>
        <button type="button" className="button" disabled={busy} onClick={() => { void confirm(true) }}>{copy.openAll}</button>
      </div></div>}>
    {updates.slice(0, 3).map(group => <EventRow key={group[0].id} sessions={group} compact notice />)}
    {updates.length > 3 && <details className="event-notice-rest">
      <summary>{copy.moreUpdates(updates.length - 3)}</summary>
      {updates.slice(3).map(group => <EventRow key={group[0].id} sessions={group} compact notice />)}
    </details>}
  </Surface>
}
