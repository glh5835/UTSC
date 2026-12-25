import { displayDate } from '../../i18n/displayDate'
import { OfficialMarket } from './OfficialMarket'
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
import { explicitRange, history, marketDay, skillPairs, viewFilter } from './marketHistory'
import { FiveDayDigest } from './DigestPage'
import { formatPercent } from './stats'

function label(bundle: UtscBundle, id: string, fallback: string) {
  return bundle.skills.find(skill => skill.skill_id === id)?.label ?? fallback
}

export function SkillCombinations({ bundle, filter }: { bundle: UtscBundle; filter: MarketFilter }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  // A pair seen once says nothing about a combination.
  const pairs = useMemo(() => skillPairs(formalJobs(bundle, filter)).filter(pair => pair.n > 1), [bundle, filter])
  return <section className="panel"><h2>{t('market.combos')}</h2>
    {pairs.length === 0 ? <p>{t('market.noRepeatedPairs')}</p> : <>
      <div className="compare-scroll"><table className="market-table">
        <thead><tr><th>{t('market.pair')}</th><th>{t('market.col.jobsMentioning')}</th><th>{t('market.col.rate')}</th></tr></thead>
        <tbody>{pairs.slice(0, open ? pairs.length : 10).map(({ids, n, d}) => <tr key={JSON.stringify(ids)}>
          <th scope="row">{ids.map(id => label(bundle, id, t('a3.profile.unknownSkill'))).join(' + ')}</th><td>{n}/{d}</td><td>{formatPercent(n/d)}</td>
        </tr>)}</tbody></table></div>
      {pairs.length > 10 && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t(open ? 'overview.less' : 'overview.more')} ({pairs.length})</button>}</>}
  </section>
}

function MarketTimeline({ bundle, filter, compact }: { bundle: UtscBundle; filter: MarketFilter; compact?: boolean }) {
  const { t, lang } = useLanguage()
  const { total, months } = useMemo(() => history(bundle, filter), [bundle, filter])
  const peak = Math.max(1, ...months.map(({stats}) => stats.f))
  return <>
    <section className="panel"><h2>{t(compact ? 'nav.trends' : 'trends.posted')}</h2>
      <p className="note">{(filter.postedFrom || filter.postedTo) && <>{[filter.postedFrom, filter.postedTo].flatMap(day => day ? [displayDate(day, lang)] : []).join(' – ')} · </>}{t('trends.scope')}</p>
      {bundle.manifest.posting_from && bundle.manifest.posting_to && <p className="note">{t('trends.coverage', {from: displayDate(bundle.manifest.posting_from, lang), to: displayDate(bundle.manifest.posting_to, lang)})}</p>}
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
          <tbody>{top.map(row => <tr key={row.skillId}><th scope="row">{label(bundle, row.skillId, t('a3.profile.unknownSkill'))}</th>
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
  return <><h1>{t('nav.trends')}</h1><OfficialMarket trends /><MarketHistoryView /></>
}
export function HomeMarketTrends() { return <MarketHistoryView compact /> }
