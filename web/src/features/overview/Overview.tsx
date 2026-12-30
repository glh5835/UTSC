import { lazy, Suspense } from 'react'
import { Navigate, Link, useLocation } from 'react-router-dom'
import { PocketHome, useCompact } from '../../components/Pocket'
import { useDataVersion } from '../../data/DataVersionContext'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { legacyMarketDestination } from '../market/marketViews'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import { Weekly } from '../weekly/HomeWeekly'
import { MarketEntry } from './Market'

import './overview.css'

// Keep the new desktop illustration/data module out of the phone's initial route chunk.
const DesktopHome = lazy(() => import('./DesktopHome').then(module => ({ default: module.DesktopHome })))

export function Overview({ examples = false }: { examples?: boolean }) {
  const { t } = useLanguage()
  const { config } = useDataVersion()
  const compact = useCompact()
  const { search, hash, state } = useLocation()
  const params = new URLSearchParams(search)
  usePageTitle(t('nav.home'))
  if (params.has('job') || params.has('jobs')) return <Navigate replace to={legacyMarketDestination(search, 'roles') + hash} state={state} />

  const demo = config.mode === 'demo' || !!config.synthetic
  return <div className={compact ? "overview" : "overview desktop-overview"}>
    {compact ? <><PocketHome examples={examples} /><MarketEntry /><Weekly/></> : <DesktopOverview demo={demo} />}
    <details className="ov-fold"><summary>{t('public.home.scopeTitle')}</summary>
      {demo && <p>{t('public.home.scope')}</p>}
      <p>{t('public.home.accounts')}</p>
      {config.mode === 'published' ? <Link to="/me">{t('nav.me')}</Link> : <p>{t('public.home.localPreferences')}</p>}
    </details>
  </div>
}

// The weekly list shares an in-flight request when both sections use the same bundle.
function DesktopOverview({ demo }: { demo: boolean }) {
  const { t } = useLanguage()
  const { phase, reload, stale } = useMarketBundle()
  const bundle = phase.phase === 'ok' ? phase.bundle : null
  return <>
    <Suspense fallback={<p className="state state-loading" role="status">{t('market.loading')}</p>}>
      <DesktopHome market={{ phase: phase.phase, bundle, stale: !!stale?.stale }} demo={demo} renderWeekly={recentSeriesIds => <Weekly recentSeriesIds={recentSeriesIds}/>} />
    </Suspense>
    {(phase.phase === 'error' || phase.phase === 'rejected') && <DatasetStatePanels phase={phase} onRetry={reload} />}
    {bundle?.manifest.run_status === 'failed' && <p role="alert">{t('market.failedRefusal')}</p>}
  </>
}
