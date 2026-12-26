import { useResultMotion } from '../../components/useResultMotion'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useNavigationType, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { useDataVersion } from '../../data/DataVersionContext'
import type { UtscBundle } from '../../data/types'
import { isFilterEmpty, type MarketFilter } from './criteria'
import { computeMarketOverview, type MarketOverview } from './stats'
import { marketDay, viewFilter } from './marketHistory'
import { currentMarketView, marketParams, usesDefaultRange, type MarketView } from './marketViews'
import { MarketNav } from './MarketNav'
import { OfficialMarket } from './OfficialMarket'
import { DatasetPicker, marketDatasets } from './DatasetPicker'
import { DatasetPanel } from './DatasetPanel'
import { FilterPanel } from './FilterPanel'
import { StatsSummary, SubtypeLegend } from './StatsPanels'
import { MarketRoleDistribution, MarketSkillStatsPanel } from './MarketReportPanels'
import { DatasetStatePanels, useMarketBundle } from './useMarketBundle'
import './marketOverview.css'

function OfficialTrendPlaceholder() {
  const { lang } = useLanguage()
  const copy = {
    zh: ['官方就业趋势', '尚未接入官方就业趋势。本站招聘样本的月度采集量不代表官方就业市场变化。'],
    en: ['Official employment trends', 'Official employment trends are not yet available. Monthly counts from this site’s job-posting sample are not official labour market trends.'],
    fr: ['Tendances officielles de l’emploi', 'Les tendances officielles ne sont pas encore disponibles. Les volumes mensuels de collecte des offres de ce site ne représentent pas les tendances officielles du marché du travail.'],
  }[lang]
  return <section className="panel" aria-labelledby="official-trends-heading">
    <h2 id="official-trends-heading">{copy[0]}</h2>
    <p className="empty-state" role="status">{copy[1]}</p>
  </section>
}

type ReportProps = {
  bundle: UtscBundle
  overview: MarketOverview
  filter: MarketFilter
  view: MarketView
  params: URLSearchParams
}

export function MarketReport({ bundle, overview, filter, view, params }: ReportProps) {
  const { t } = useLanguage()
  if (view === 'official') return <OfficialTrendPlaceholder />
  if (!bundle.market_jobs.length) return <p className="empty-state" role="status">{t('market.emptyPackage')}</p>
  const noMatches = !overview.stats.f && <p className="empty-state" role="status">{t('market.noMatchingJobs')}</p>
  // The directory intentionally includes other roles under the same non-role filters.
  if (view === 'roles') return <>
    {noMatches}
    <MarketRoleDistribution overview={overview} selected={filter.roles}
      roleLink={role => {
        const next = marketParams(params, 'technical')
        next.set('role', role)
        return '/market?' + next
      }} />
  </>
  if (noMatches) return noMatches
  return <MarketSkillStatsPanel stats={overview.stats} skills={bundle.skills} category={view} />
}

/**
 * A2 market overview (/market). Formal market statistics over a versioned
 * contract package: role sample distribution, role/area/level/date
 * filters (OR within a dimension, AND across dimensions) and technical/soft
 * skill mention rates. Public page — no sign-in involved; A1 account state
 * is untouched by this page.
 *
 * Filter state lives in the URL: tab changes push history and modal filter apply replaces its overlay entry, so
 * reload and back/forward restore the exact view. The lang parameter is
 * owned by the LanguageContext on the real query string and never overrides
 * filter parameters.
 */
export function MarketPage() {
  const { t } = useLanguage()
  const { config } = useDataVersion()
  usePageTitle(t('nav.market'))
  const [params, setParams] = useSearchParams()
  const navigation = useNavigationType()
  const datasets = marketDatasets(config)
  const dataset = datasets.find(entry => entry.id === params.get('dataset')) ?? datasets[0]
  const { phase, stale, reload } = useMarketBundle(dataset.path)
  const bundle = phase.phase === 'ok' && phase.bundle.manifest.run_status !== 'failed' ? phase.bundle : null
  const end = bundle ? marketDay(bundle, config.mode !== 'published') : null
  const filter = useMemo(() => viewFilter(params, end), [params, end])
  const view = currentMarketView(params, filter)
  const overview = useMemo(() => bundle && computeMarketOverview(bundle, filter), [bundle, filter])
  const results = useResultMotion<HTMLDivElement>(overview)

  // Role links may be far down the list. Bring navigation back into view on drill-down,
  // while letting PagePosition restore the previous scroll position on Back.
  const page = useRef<HTMLDivElement>(null)
  const previous = useRef(view)
  useLayoutEffect(() => {
    if (navigation === 'PUSH' && previous.current !== view && page.current) {
      if (page.current.getBoundingClientRect().top < 0) page.current.scrollIntoView({ block: 'start' })
      if (document.activeElement === document.body) {
        page.current.querySelector<HTMLElement>('nav a[aria-current]')?.focus({ preventScroll: true })
      }
    }
    previous.current = view
  }, [view, navigation])

  function selectDataset(id: string) {
    const next = marketParams(params, view)
    if (id === datasets[0].id) next.delete('dataset')
    else next.set('dataset', id)
    setParams(next, { replace: true })
  }
  return <div className="market-explorer" ref={page}>
    <h1>{t('nav.market')}</h1>
    <MarketNav view={view} params={params} />
    <div className="market-tools">
      {bundle && <FilterPanel filter={filter} bundle={bundle} implicitRange={usesDefaultRange(params)}
        onChange={next => setParams(marketParams(params, view, next, filter), { replace: true })} />}
      <OfficialMarket asPanel />
      {bundle && overview && <DatasetPanel bundle={bundle} stale={stale}>
        {!isFilterEmpty(filter) && <p className="state state-ok" role="status" aria-live="polite">{t('market.filterActive')}</p>}
        <StatsSummary stats={overview.stats} formalTotal={overview.formalTotal} />
        {(filter.postedFrom || filter.postedTo) && <p className="note">
          {t('overview.period')} · {filter.postedFrom ?? '…'} – {filter.postedTo ?? '…'}
        </p>}
        <p className="note">{t('overview.roles')} · {t('market.distributionKey')}</p>
        <p className="note">{t('market.scopeNote')}</p>
        {filter.roles.length > 0 && <p className="note">{t('market.roleDistributionNote')}</p>}
        <SubtypeLegend bundle={bundle} />
        <p className="note">{t('market.exclusionsNote', {
          roleReview: overview.exclusions.roleNeedsReview,
          roleOutside: overview.exclusions.roleOutsideScope,
          levelReview: overview.exclusions.levelNeedsReview + overview.exclusions.levelNotFormal,
        })}</p>
      </DatasetPanel>}
    </div>
    <DatasetStatePanels phase={phase} onRetry={reload} />
    {phase.phase === 'ok' && phase.bundle.manifest.run_status === 'failed' && (
      <section className="panel panel-error" role="alert">
        <h2>{t('market.failedTitle')}</h2>
        <p>{t('market.failedRefusal')}</p>
      </section>
    )}
    {view === 'official' ? <div className="market-report"><OfficialTrendPlaceholder /></div> : bundle && overview && <div ref={results} className="market-report" aria-live="polite">
      <MarketReport {...{ bundle, overview, filter, view, params }} />
    </div>}
    <DatasetPicker datasets={datasets} selected={dataset.id} onSelect={selectDataset} asPanel />
  </div>
}
