import { useEffect, useState } from 'react'
import { useDataVersion } from '../../data/DataVersionContext'
import { editionBoundary, fetchEditionManifest, type EditionManifest } from './eventEdition'
import { checkLiveEditionReceipt, type ReceiptStatus } from './liveEditionReceipt'

type Phase = 'loading' | 'waiting' | 'ok' | 'unavailable'
type Loaded = { id: string; phase: Phase; manifest: EditionManifest | null }
const RETRIES = [15_000, 45_000, 120_000, 120_000] // 0, 15, 60, 180, 300 seconds; bounded
const REQUEST_TIMEOUT = 8000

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
  const [loaded, setLoaded] = useState<Loaded>({ id, phase: 'loading', manifest: null })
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
  useEffect(() => {
    if (!target) {
      setLoaded({ id, phase: 'unavailable', manifest: null })
      return
    }
    let stopped = false
    let retryTimer: number | undefined
    let controller: AbortController | undefined
    let deadline: number | undefined
    setLoaded({ id, phase: 'loading', manifest: null })
    async function attempt(n: number) {
      controller = new AbortController()
      deadline = window.setTimeout(() => controller?.abort(), REQUEST_TIMEOUT)
      let manifest: EditionManifest | null = null
      try { manifest = await fetchEditionManifest(target!, id, controller.signal) } catch { /* unavailable */ }
      finally { window.clearTimeout(deadline) }
      if (stopped) return
      if (manifest) {
        setLoaded({ id, phase: 'ok', manifest }); return
      }
      const delay = RETRIES[n]
      setLoaded({ id, phase: delay === undefined ? 'unavailable' : 'waiting', manifest: null })
      if (delay !== undefined) retryTimer = window.setTimeout(() => { void attempt(n + 1) }, delay)
    }
    void attempt(0)
    return () => {
      stopped = true; controller?.abort()
      window.clearTimeout(retryTimer); window.clearTimeout(deadline)
    }
  }, [target, id, nonce])

  // A manual retry should not reload or replace a successfully sealed edition.
  const current: Loaded = !target ? { id, phase: 'unavailable', manifest: null }
    : loaded.id !== id ? { id, phase: 'loading', manifest: null } : loaded
  const reload = () => { if (current.phase !== 'ok' || receiptStatus !== 'current') setNonce(n => n + 1) }
  const refreshPage = () => window.location.reload()
  return { ...current, now, reload, refreshPage,
    receiptStatus: target ? receiptStatus : 'unavailable' as ReceiptStatus }

}
