import { lazy, Suspense, useMemo } from 'react'
import { Navigate, Link, useLocation } from 'react-router-dom'
import { PocketHome, Icon, useCompact } from '../../components/Pocket'
import { useDataVersion } from '../../data/DataVersionContext'
import type { UtscBundle } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { legacyMarketDestination } from '../market/marketViews'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import { DigestEntry } from '../market/DigestPage'
import { weeklyStrings } from '../email/weeklyStrings'
import { overview } from './model'
import { MarketEntry, Week } from './Market'

import './overview.css'

// Keep the new desktop illustration/data module out of the phone's initial route chunk.
const DesktopHome = lazy(() => import('./DesktopHome').then(module => ({ default: module.DesktopHome })))

function Weekly() {
  const { t, lang } = useLanguage()
  return <aside className="ov-weekly"><h2>Career Navigator Weekly</h2><p id="home-weekly-preview-note" hidden>{t('overview.weekly')}</p>
    <Link to="/me/email" aria-describedby="home-weekly-preview-note">{t('my.email')} <Icon name="next" /></Link>
    <Link to="/weekly" aria-describedby="home-weekly-preview-note">{weeklyStrings[lang].openPreview} <Icon name="next" /></Link>
  </aside>
}

function Content({ bundle, demo }: { bundle: UtscBundle; demo: boolean }) {
  const { t } = useLanguage()
  const data = useMemo(() => overview(bundle, demo), [bundle, demo])
  if (!data) return <p role="alert">{t('market.failedRefusal')}</p>
  return <>
    {bundle.manifest.run_status === 'partial' && <p role="note">{t('market.partialBanner')}</p>}
    <Week data={data} demo={demo}/>
  </>
}

export function Overview({ examples = false }: { examples?: boolean }) {
  const { t } = useLanguage()
  const { config } = useDataVersion()
  const { phase, reload, stale } = useMarketBundle()
  const compact = useCompact()
  const { search, hash, state } = useLocation()
  const params = new URLSearchParams(search)
  usePageTitle(t('nav.home'))
  if (params.has('job') || params.has('jobs')) return <Navigate replace to={legacyMarketDestination(search, 'roles') + hash} state={state} />

  const demo = config.mode === 'demo' || !!config.synthetic
  return <div className={compact ? "overview" : "overview desktop-overview"}>
    {compact ? <PocketHome examples={examples} /> : <Suspense fallback={<p className="state state-loading" role="status">{t('market.loading')}</p>}><DesktopHome market={{ phase: phase.phase, bundle: phase.phase === 'ok' ? phase.bundle : null, stale: !!stale?.stale }} demo={demo}/></Suspense>}
    <div className="digest-frame" aria-busy={phase.phase === 'loading'}>
      <DigestEntry bundle={phase.phase === 'ok' ? phase.bundle : null}/>
    </div>
    {stale?.stale && <p className="ov-caution">{t('overview.older')} · {stale.ageDays} d</p>}
    <div className={phase.phase === 'loading' ? 'ov-wait' : undefined}>
      <DatasetStatePanels phase={phase} onRetry={reload}/>
      {phase.phase === 'ok' && <Content bundle={phase.bundle} demo={demo}/>}
    </div>
    {compact && <MarketEntry />}
    <Weekly/>
    <details className="ov-fold"><summary>{t('public.home.scopeTitle')}</summary>
      {demo && <p>{t('public.home.scope')}</p>}
      <p>{t('public.home.accounts')}</p>
      {config.mode === 'published' ? <Link to="/me">{t('nav.me')}</Link> : <p>{t('public.home.localPreferences')}</p>}
    </details>
  </div>
}
