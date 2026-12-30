import { OfficialTrends } from './OfficialTrendsChart'
import { useResultMotion } from '../../components/useResultMotion'
import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { useDataVersion } from '../../data/DataVersionContext'
import type { UtscBundle } from '../../data/types'
import { isFilterEmpty, type CanonicalRoleId, type MarketFilter } from './criteria'
import { compareRoles, computeMarketOverview, type MarketOverview } from './stats'
import { marketDay, viewFilter } from './marketHistory'
import { comparisonParams, comparisonSelection, currentMarketView, isComparisonView, marketParams, usesDefaultRange, type MarketView } from './marketViews'
import { MarketNav } from './MarketNav'
import { OfficialMarket } from './OfficialMarket'
import { DatasetPicker, marketDatasets } from './DatasetPicker'
import { DatasetPanel } from './DatasetPanel'
import { FilterPanel } from './FilterPanel'
import { StatsSummary, SubtypeLegend } from './StatsPanels'
import { MarketRoleDistribution, MarketSkillStatsPanel } from './MarketReportPanels'
import { DatasetStatePanels, useMarketBundle } from './useMarketBundle'
import { ComparisonRoles, ComparisonResults } from './ComparePage'
import { defaultRoles } from './compareCharts'
import { serializeComparisonParams } from './filterParams'
import './marketOverview.css'

type ReportProps = {
  bundle: UtscBundle
  overview: MarketOverview
  filter: MarketFilter
  view: MarketView
  params: URLSearchParams
  /** A new value draws the skill ranking again from zero. */
  drawing?: number
}

export function MarketReport({ bundle, overview, filter, view, params, drawing }: ReportProps) {
  const { t } = useLanguage()
  if (view === 'official') return <OfficialTrends />
  const noMatches = !overview.stats.f && <p className="empty-state" role="status">{t('market.noMatchingJobs')}</p>
  // The directory intentionally includes other roles under the same non-role filters.
  if (isComparisonView(view)) return <>
    <MarketRoleDistribution overview={overview} selected={filter.roles}
      roleLink={role => {
        const next = marketParams(params, 'technical')
        next.set('role', role)
        return '/market?' + next
      }} />
  </>
  if (!bundle.market_jobs.length) return <p className="empty-state" role="status">{t('market.emptyPackage')}</p>
  if (noMatches) return noMatches
  return <MarketSkillStatsPanel stats={overview.stats} skills={bundle.skills} category={view === 'technical' ? 'technical' : 'soft'} drawing={drawing} />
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
const legacyDistributionEntries = new Set<string>()

export function MarketPage() {
  const { t } = useLanguage()
  const { config } = useDataVersion()
  usePageTitle(t('nav.market'))
  const [params, setParams] = useSearchParams()
  const navigation = useNavigationType()
  const location = useLocation()
  const datasets = marketDatasets(config)
  const dataset = datasets.find(entry => entry.id === params.get('dataset')) ?? datasets[0]
  const { phase, stale, reload } = useMarketBundle(dataset.path)
  // Postings that this site collected, as opposed to a synthetic demonstration.
  const sample = config.mode === 'published' && !config.synthetic
  const bundle = phase.phase === 'ok' && phase.bundle.manifest.run_status !== 'failed' ? phase.bundle : null
  const end = bundle ? marketDay(bundle, config.mode !== 'published') : null
  const filter = useMemo(() => viewFilter(params, end), [params, end])
  const view = currentMarketView(params, filter)
  const comparing = isComparisonView(view)
  const sharedFilter = useMemo(() => ({ ...filter, roles: [] }), [filter])
  const reportFilter = comparing ? sharedFilter : filter
  const overview = useMemo(() => bundle && computeMarketOverview(bundle, reportFilter), [bundle, reportFilter])
  const selected = useMemo(() => comparing ? comparisonSelection(params, overview ? defaultRoles(overview) : []) : [], [comparing, params, overview])
  const rows = useMemo(() => bundle && comparing ? compareRoles(bundle, sharedFilter, selected) : [], [bundle, comparing, sharedFilter, selected])
  const results = useResultMotion<HTMLDivElement>(overview)
  const [presses, setPresses] = useState(0)

  // Role links may be far down the list. Bring navigation back into view on drill-down,
  // while letting PagePosition restore the previous scroll position on Back.
  const page = useRef<HTMLDivElement>(null)
  const previous = useRef(view)
  const navAutofocus = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (navigation === 'PUSH' && previous.current !== view && page.current) {
      if (page.current.getBoundingClientRect().top < 0) page.current.scrollIntoView({ block: 'start' })
      if (document.activeElement === document.body) {
        navAutofocus.current = page.current.querySelector<HTMLElement>('nav a[aria-current]')
        navAutofocus.current?.focus({ preventScroll: true })
      }
    }
    previous.current = view
  }, [view, navigation])

  // Restore only an ordinary role drill-down's originating focus on Back.
  // PagePosition still owns scroll; this token never forces a new history entry.
  const roleReturns = useRef(new Map<string, { role: string; target: string; index: number }>())
  const previousEntry = useRef({ url: location.pathname + location.search + location.hash, index: typeof window === 'undefined' ? undefined : history.state?.idx })
  const entryId = location.key + location.pathname + location.search + location.hash
  function rememberRole(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const anchor = (event.target as Element).closest<HTMLAnchorElement>('a[data-market-role]')
    const index = history.state?.idx
    if (!anchor || !anchor.dataset.marketRole || typeof index !== 'number' || (anchor.target && anchor.target !== '_self')) return
    roleReturns.current.set(entryId, { role: anchor.dataset.marketRole, target: anchor.hash.slice(1), index })
    if (roleReturns.current.size > 60) roleReturns.current.delete(roleReturns.current.keys().next().value!)
  }
  useLayoutEffect(() => {
    const prior = previousEntry.current
    const index = history.state?.idx
    previousEntry.current = { url: location.pathname + location.search + location.hash, index }
    const token = roleReturns.current.get(entryId)
    if (navigation !== 'POP' || !comparing || !token || token.index !== index ||
        prior.index !== token.index + 1 || prior.url !== token.target) return
    const frame = requestAnimationFrame(() => {
      // The drill-down itself may have focused the technical tab. Only that
      // automatic focus (or body) is safe to replace on the exact Back entry.
      if ((document.activeElement !== document.body && document.activeElement !== navAutofocus.current) || document.querySelector('dialog[open]')) return
      const anchor = distribution.current?.querySelector<HTMLElement>('a[data-market-role="' + token.role + '"]')
      anchor?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [entryId, navigation, comparing, location.pathname, location.search, location.hash])

  const distribution = useRef<HTMLDivElement>(null)
  const legacyPending = useRef(view === 'roles')
  // Preserve browser entry scroll on revisits; legacy entry anchors once, not
  // after each filter refresh or when Back restores a prior scroll position.
  useLayoutEffect(() => {
    if (view !== 'roles') legacyPending.current = true
    if (view !== 'roles' || !bundle || !legacyPending.current) return
    if (legacyDistributionEntries.has(entryId)) {
      legacyPending.current = false
      return
    }
    const frame = requestAnimationFrame(() => {
      if (!jumpToDistribution()) return
      legacyPending.current = false
      legacyDistributionEntries.add(entryId)
      if (legacyDistributionEntries.size > 60) legacyDistributionEntries.delete(legacyDistributionEntries.values().next().value!)
    })
    return () => cancelAnimationFrame(frame)
  }, [view, bundle, entryId])
  function jumpToDistribution() {
    const heading = distribution.current?.querySelector<HTMLElement>('h2')
    if (!heading) return false
    heading.focus({ preventScroll: true })
    heading.scrollIntoView({ block: 'start' })
    return true
  }
  function toggleRole(id: CanonicalRoleId) {
    const next = selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]
    setParams(comparisonParams(params, view, next))
  }
  function applyFilter(next: MarketFilter) {
    setParams(comparing
      ? comparisonParams(params, view, next.roles, next, sharedFilter)
      : marketParams(params, view, next, filter), { replace: true })
  }
  function selectDataset(id: string) {
    const next = marketParams(params, view)
    if (id === datasets[0].id) next.delete('dataset')
    else next.set('dataset', id)
    setParams(next, { replace: true })
  }
  return <div className="market-explorer" ref={page}>
    <h1>{t('nav.market')}</h1>
    <p className="lead">{t('market.intro')}</p>
    <MarketNav view={view} params={params} onAgain={() => setPresses(presses + 1)} />
    <div className="market-tools">
      {view !== 'official' && bundle && <FilterPanel filter={comparing ? { ...sharedFilter, roles: selected } : filter} bundle={bundle} implicitRange={usesDefaultRange(params)}
        compareMode={comparing} onChange={applyFilter} />}
      {view === 'official' ? <OfficialMarket asPanel /> : bundle && <p className="market-source">{t(sample ? 'market.sampleSource' : 'market.dataset.demo.note')}</p>}
      {view !== 'official' && bundle && overview && <DatasetPanel bundle={bundle} stale={stale}>
        {sample && <><p>{t('market.sampleOrigin')}</p><p>{t('market.sampleMeaning')}</p></>}
        {!isFilterEmpty(reportFilter) && <p className="state state-ok" role="status" aria-live="polite">{t('market.filterActive')}</p>}
        <StatsSummary stats={overview.stats} formalTotal={overview.formalTotal} />
        {(filter.postedFrom || filter.postedTo) && <p className="note">
          {t('overview.period')} · {filter.postedFrom ?? '…'} – {filter.postedTo ?? '…'}
        </p>}
        <p className="note">{t('overview.roles')} · {t('market.distributionKey')}</p>
        <p className="note">{t('market.scopeNote')}</p>
        {(comparing || filter.roles.length > 0) && <p className="note">{t('market.roleDistributionNote')}</p>}
        <SubtypeLegend bundle={bundle} />
        <p className="note">{t('market.exclusionsNote', {
          roleReview: overview.exclusions.roleNeedsReview,
          roleOutside: overview.exclusions.roleOutsideScope,
          levelReview: overview.exclusions.levelNeedsReview + overview.exclusions.levelNotFormal,
        })}</p>
      </DatasetPanel>}
    </div>
    {view !== 'official' && <DatasetStatePanels phase={phase} onRetry={reload} loadingMotion={comparing} />}
    {view !== 'official' && phase.phase === 'ok' && phase.bundle.manifest.run_status === 'failed' && (
      <section className="panel panel-error" role="alert">
        <h2>{t('market.failedTitle')}</h2>
        <p>{t('market.failedRefusal')}</p>
      </section>
    )}
    {view === 'official' ? <div className="market-report"><OfficialTrends /> </div> : bundle && overview && <>
      {comparing && <>
        <div className="market-comparison-intro">
          <p className="lead">{t('compare.intro')}</p>
          <button type="button" className="read-more" onClick={jumpToDistribution}>{t('overview.roles')} <span aria-hidden="true">↓</span></button>
        </div>
        <ComparisonRoles selected={selected} onToggle={toggleRole} />
        <ComparisonResults bundle={bundle} selected={selected} rows={rows}
          revision={dataset.id + '?' + serializeComparisonParams(sharedFilter, selected)} />
      </>}
      <div ref={node => { results.current = node; distribution.current = node }} className="market-report" aria-live="polite" onClickCapture={rememberRole}>
        <MarketReport {...{ bundle, overview, filter: comparing ? { ...sharedFilter, roles: view === 'roles' && filter.roles.length ? filter.roles : selected } : filter, view, params }}
          drawing={presses} />
      </div>
    </>}
    {view !== 'official' && <DatasetPicker datasets={datasets} selected={dataset.id} onSelect={selectDataset} asPanel />}
  </div>
}
