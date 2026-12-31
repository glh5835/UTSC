import { useEffect, useState } from 'react'
import { useDataVersion } from '../../data/DataVersionContext'
import { editionBoundary } from './eventEdition'
import { checkLiveEditionReceipt, type ReceiptStatus } from './liveEditionReceipt'

const REQUEST_TIMEOUT = 8000
const HISTORICAL = Object.freeze({})

/** One mounted account/session shares a single edition across home, settings and
 * login notices. Recompute on foreground, reconnect and exact Toronto boundary;
 * an old issue must cease to render even before the new network response. */
export function useEditionManifest() {
  const { config } = useDataVersion()
  const livePin = config.eventEditionLivePin
  const target = config.mode === 'published' && !config.synthetic && config.deploymentPath === '/deployment.json' && livePin
    ? config.eventEditionTarget : undefined
  const [now, setNow] = useState(() => new Date())
  const edition = editionBoundary(now)
  const id = edition.id
  const [nonce, setNonce] = useState(0)
  const [receiptStatus, setReceiptStatus] = useState<ReceiptStatus>('checking')
  useEffect(() => {
    if (!target || !livePin) { setReceiptStatus('unavailable'); return }
    let stopped = false
    let controller: AbortController | null = null
    let timeout: number | undefined
    let outdated = false
    async function verify() {
      if (stopped || document.hidden || controller || outdated) return
      controller = new AbortController()
      timeout = window.setTimeout(() => controller?.abort(), REQUEST_TIMEOUT)
      const result = await checkLiveEditionReceipt(target!, livePin!, controller.signal)
      window.clearTimeout(timeout); controller = null
      if (stopped) return
      if (result === 'outdated') outdated = true
      setReceiptStatus(old => old === 'outdated' ? old : result)
    }
    // Poll only while visible; keep an outdated result sticky until the user
    // deliberately refreshes. A reload is never triggered automatically.
    void verify()
    const timer = window.setInterval(verify,60_000)
    const refresh = () => { void verify() }
    window.addEventListener('focus',refresh); window.addEventListener('online',refresh)
    document.addEventListener('visibilitychange',refresh)
    return () => {
      stopped = true; controller?.abort(); window.clearTimeout(timeout); window.clearInterval(timer)
      window.removeEventListener('focus',refresh); window.removeEventListener('online',refresh)
      document.removeEventListener('visibilitychange',refresh)
    }
  }, [target, livePin, nonce])
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = window.setInterval(refresh, 60_000)
    const boundary = window.setTimeout(refresh, Math.max(1, edition.next.getTime() - Date.now() + 10))
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer); window.clearTimeout(boundary)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [id, edition.next.getTime()])
  // A normal demo has no approval-time metadata; show only historical rows.
  const times = config.mode === 'demo' ? (config.opportunityFirstPublished ?? HISTORICAL) : config.opportunityFirstPublished
  const approvalStatus = config.mode === 'demo' ? 'current' as const : receiptStatus
  const reload = () => setNonce(n => n + 1)
  return { id, now, times, reload, refreshPage: () => window.location.reload(),
    receiptStatus: approvalStatus, phase: !times ? 'unavailable' as const : 'ok' as const }
}
