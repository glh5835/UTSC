import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { eventSyncCopy } from './eventSyncCopy'
import type { useWeeklyAccount } from './WeeklyFeed'

export function EventSyncStatus({ feed, compact = false }: {
  feed: ReturnType<typeof useWeeklyAccount>; compact?: boolean
}) {
  const {lang} = useLanguage(), copy = eventSyncCopy[lang]
  const [error, setError] = useState(false)
  if (!feed.userId) return null
  if (feed.state.phase === 'loading') return <p role="status">{copy.loading}</p>
  if (feed.unreadable || feed.failed) return <div role="alert">
    {feed.unreadable ? copy.unavailable : copy.failed} <button type="button" onClick={feed.retry}>{copy.retry}</button>
  </div>
  if (feed.state.saving) return <p role="status">{copy.saving}</p>
  if (feed.state.legacy) return compact
    ? <p>{copy.choose} <Link to="/weekly">{copy.oldLink}</Link></p>
    : <div className="event-suggestion"><p>{copy.legacy}</p>
      {error && <p role="alert">{copy.failed}</p>}
      <button type="button" onClick={async () => setError(!await feed.model.initialize(true))}>{copy.use}</button>
      <button type="button" className="event-clear" onClick={async () => setError(!await feed.model.initialize(false))}>{copy.fresh}</button>
    </div>
  if (feed.state.importSuperseded) return <p role="status">{copy.superseded}</p>
  return compact ? null : <p>{copy.synced}</p>
}
