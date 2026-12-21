import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { useDataVersion } from '../../data/DataVersionContext'
import type { UtscBundle } from '../../data/types'
import { formalJobs, type MarketFilter } from './criteria'
import { serializeFilter } from './filterParams'
import { FilterPanel } from './FilterPanel'
import { DatasetStatePanels, useMarketBundle } from './useMarketBundle'
import { digestIssues, explicitRange, history, marketDay, skillPairs, viewFilter } from './marketHistory'
import { formatPercent } from './stats'

function label(bundle: UtscBundle, id: string) {
  return bundle.skills.find(skill => skill.skill_id === id)?.label ?? id.replaceAll('_', ' ')
}

export function SkillCombinations({ bundle, filter }: { bundle: UtscBundle; filter: MarketFilter }) {
  const { t } = useLanguage()
  const pairs = useMemo(() => skillPairs(formalJobs(bundle, filter)), [bundle, filter])
  return <section className="panel"><h2>{t('market.combos')}</h2>
    {pairs.length === 0 ? <p>{t('market.noneMentioned')}</p> :
      <div className="compare-scroll"><table className="market-table">
        <thead><tr><th>{t('market.pair')}</th><th>{t('market.col.jobsMentioning')}</th><th>{t('market.col.rate')}</th></tr></thead>
        <tbody>{pairs.map(({ids, n, d}) => <tr key={JSON.stringify(ids)}>
          <th scope="row">{ids.map(id => label(bundle, id)).join(' + ')}</th><td>{n}/{d}</td><td>{formatPercent(n/d)}</td>
        </tr>)}</tbody></table></div>}
  </section>
}

function MarketTimeline({ bundle, filter, compact }: { bundle: UtscBundle; filter: MarketFilter; compact?: boolean }) {
  const { t } = useLanguage()
  const { total, months } = useMemo(() => history(bundle, filter), [bundle, filter])
  const peak = Math.max(1, ...months.map(({stats}) => stats.f))
  return <>
    <section className="panel"><h2>{t(compact ? 'nav.trends' : 'trends.posted')}</h2>
      <p className="note">{(filter.postedFrom || filter.postedTo) && <>{filter.postedFrom ?? '…'} – {filter.postedTo ?? '…'} · </>}{t('trends.scope')}</p>
      {bundle.manifest.posting_from && bundle.manifest.posting_to && <p className="note">{t('trends.coverage', {from: bundle.manifest.posting_from, to: bundle.manifest.posting_to})}</p>}
      <ul className="monthly-bars" aria-label={t('trends.posted')}>{months.map(({month, stats}) =>
        <li key={month}><span>{month}</span><span className="bar-track"><span className="bar-fill" style={{width: (100 * stats.f / peak) + '%'}} /></span><strong>{stats.f || '—'}</strong></li>)}</ul>
      {!total.f && <p role="status">{t('market.noMatchingJobs')}</p>}
      {compact && <Link to="/trends">{t('trends.more')} →</Link>}
    </section>
    {!compact && (['technical','soft'] as const).map(category => {
      const top = total[category].filter(row => row.n > 0).slice(0, 5)
      return <section key={category} className="panel"><h2>{t(category === 'technical' ? 'trends.topTechnical' : 'trends.topSoft')}</h2>
        {top.length ? <div className="compare-scroll"><table className="market-table">
          <thead><tr><th>{t('market.col.skill')}</th><th>{t('trends.overall')}</th>{months.map(({month}) => <th key={month}>{month}</th>)}</tr></thead>
          <tbody>{top.map(row => <tr key={row.skillId}><th scope="row">{label(bundle, row.skillId)}</th>
            <td>{formatPercent(row.rate)} <small>({row.n}/{total.d})</small></td>
            {months.map(({month, stats}) => {
              const rate = stats[category].find(s => s.skillId === row.skillId)?.rate ?? null
              return <td key={month}>{rate === 0 ? '0/' + stats.d : formatPercent(rate)}</td>
            })}
          </tr>)}</tbody></table></div> : <p>{t(total.d ? 'market.noneMentioned' : 'market.noAnalyzableData')}</p>}
      </section>
    })}
  </>
}

export function FiveDayDigest({ bundle }: { bundle: UtscBundle }) {
  const { t, lang } = useLanguage()
  const [issue, setIssue] = useState(0)
  const asOf = bundle.manifest.generated_at.slice(0, 10)
  const { config } = useDataVersion()
  const issues = useMemo(() => config.marketDigests ?? digestIssues(bundle), [config.marketDigests, bundle])
  if (!issues.length) return null
  const active = Math.min(issue, issues.length - 1)
  const {period, count, analyzable, gains, comparable} = issues[active]
  return <section className="panel digest"><h2>{t('digest.title')}</h2>
    <label>{t('digest.issue')} <select value={active} onChange={event => setIssue(Number(event.target.value))}>
      {issues.map(({period: p}, i) => <option key={p.postedFrom} value={i}>{p.postedFrom} – {p.postedTo}</option>)}</select></label>
    <p className="note">{t('digest.note')} · {t('manifest.generatedAt')} {asOf}</p>
    <strong>{t('digest.count', { n: count, d: analyzable })}</strong>
    <h3>{t('digest.gain')}</h3>
    {comparable && gains.length ? <ul>{gains.map(g => <li key={g.id}>{label(bundle, g.id)} · +{t('digest.change', {n: g.points.toLocaleString(lang, {maximumFractionDigits: 1})})}</li>)}</ul>
      : <p>{t(comparable ? 'digest.noGain' : 'digest.noComparison')}</p>}
    <Link to={'/market?from=' + period.postedFrom + '&to=' + period.postedTo}>{t('nav.market')} →</Link>
  </section>
}

function MarketHistoryView({ compact = false }: { compact?: boolean }) {
  const { t } = useLanguage()
  const { config } = useDataVersion()
  const { phase, reload } = useMarketBundle()
  const [params, setParams] = useSearchParams()
  const bundle = phase.phase === 'ok' ? phase.bundle : null
  const end = bundle ? marketDay(bundle, config.mode !== 'published') : null
  const filter = useMemo(() => viewFilter(compact ? new URLSearchParams() : params, end), [compact, params, end])
  return <>
    <DatasetStatePanels phase={phase} onRetry={reload}/>
    {bundle && (bundle.manifest.run_status === 'failed' ? <p role="alert">{t('market.failedRefusal')}</p> : <>
      {!compact && <FilterPanel filter={filter} onChange={next => setParams(explicitRange(serializeFilter(next), next))}/>}
      <MarketTimeline bundle={bundle} filter={filter} compact={compact}/>
      {compact && <FiveDayDigest bundle={bundle}/>}
    </>)}
  </>
}
export function TrendsPage() {
  const { t } = useLanguage()
  usePageTitle(t('nav.trends'))
  return <><h1>{t('nav.trends')}</h1><MarketHistoryView /></>
}
export function HomeMarketTrends() { return <MarketHistoryView compact /> }
