import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  BundleFetchError,
  loadAndValidateBundle,
  type ValidationIssue,
} from '../../data/validation'
import { stalenessInfo } from '../../data/staleness'
import type { UtscBundle } from '../../data/types'
import { useDataVersion } from '../../data/DataVersionContext'

export type LoadPhase =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'rejected'; issues: ValidationIssue[] }
  | { phase: 'ok'; bundle: UtscBundle }

export interface DatasetResult {
  phase: LoadPhase
  stale: { ageDays: number; stale: boolean; thresholdDays: number } | null
  reload: () => void
}

// A restored session can mount the login notice and the home dashboard together.
// Share their in-flight work only. A later retry must always fetch again.
type ValidatedLoad = ReturnType<typeof loadAndValidateBundle>
type Validator = Parameters<typeof loadAndValidateBundle>[1]
const activeLoads = new WeakMap<Validator, Map<string, ValidatedLoad>>()
export function loadSharedBundle(url: string, validate: Validator) {
  const active = activeLoads.get(validate) ?? new Map<string, ValidatedLoad>()
  const existing = active.get(url)
  if (existing) return existing
  const loading = loadAndValidateBundle(url, validate).finally(() => active.delete(url))
  active.set(url, loading)
  activeLoads.set(validate, active)
  return loading
}

/** Loads and validates one bundle URL; shared by the market pages with the
 * same whole-bundle rejection semantics as the sample viewer. */
export function useMarketBundle(url?: string): DatasetResult {
  const { config, validator } = useDataVersion()
  const targetUrl = url ?? config.marketBundlePath
  const [startedUrl, setStartedUrl] = useState(targetUrl)
  const [phase, setPhase] = useState<LoadPhase>({ phase: 'loading' })
  const [stale, setStale] = useState<DatasetResult['stale']>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const requestRef = useRef(0)

  useEffect(() => {
    const request = ++requestRef.current
    setStartedUrl(targetUrl)
    setPhase({ phase: 'loading' })
    setStale(null)
    let cancelled = false
    async function run() {
      try {
        const validate = await validator()
        if (cancelled || request !== requestRef.current) return
        const result = await loadSharedBundle(targetUrl, validate)
        if (cancelled || request !== requestRef.current) return
        if (result.status === 'ok') {
          if (config.mode === 'published' && config.datasetVersion && result.bundle.manifest.dataset_version !== config.datasetVersion) {
            setPhase({ phase: 'rejected', issues: [{ code: 'boundary', message: 'Bundle does not match the pinned dataset version' }] })
            return
          }
          setStale(stalenessInfo(result.bundle.manifest.generated_at, new Date()))
          setPhase({ phase: 'ok', bundle: result.bundle })
        } else {
          setPhase({ phase: 'rejected', issues: result.issues })
        }
      } catch (error) {
        if (cancelled || request !== requestRef.current) return
        if (!(error instanceof BundleFetchError)) {
          console.error('Unexpected bundle load failure', error)
        }
        setPhase({ phase: 'error' })
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [targetUrl, retryNonce, validator, config.mode, config.datasetVersion])

  return { phase: startedUrl === targetUrl ? phase : { phase: 'loading' }, stale: startedUrl === targetUrl ? stale : null, reload: () => setRetryNonce((n) => n + 1) }
}

/** Loading / fetch-error / rejected panel shared by both market pages. */
export function DatasetStatePanels({ phase, onRetry, loadingMotion = false }: {
  phase: LoadPhase
  onRetry: () => void
  loadingMotion?: boolean
}) {
  const { t } = useLanguage()
  switch (phase.phase) {
    case 'loading':
      return (
        <p className={loadingMotion ? 'state state-loading catalog-loading' : 'state state-loading'} role="status" aria-live="polite">
          {t('market.loading')}
        </p>
      )
    case 'error':
      return (
        <section className="panel panel-error" aria-live="assertive">
          <h2>{t('sample.errorTitle')}</h2>
          <p>{t('market.errorMessage')}</p>
          <button type="button" onClick={onRetry}>
            {t('sample.retry')}
          </button>
        </section>
      )
    case 'rejected':
      return (
        <section className="panel panel-error" aria-live="assertive">
          <h2>{t('sample.errorTitle')}</h2>
          <p>{t('market.errorMessage')}</p>
          <button type="button" onClick={onRetry}>
            {t('sample.retry')}
          </button>
        </section>
      )
    default:
      return null
  }
}
