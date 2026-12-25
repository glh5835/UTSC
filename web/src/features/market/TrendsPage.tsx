import { displayDate } from '../../i18n/displayDate'
import { OfficialMarket } from './OfficialMarket'
import { useMemo, useState } from 'react'
import { ReadMore } from '../../components/Surface'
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
  const { t, lang } = useLanguage()
  const [expanded, setExpanded] = useState(false)
  const pairs = useMemo(() => skillPairs(formalJobs(bundle, filter)).filter(pair => pair.n > 1), [bundle, filter])
  const names = useMemo(() => new Map(bundle.skills.map(skill => [skill.skill_id, skill.label])), [bundle])
  const pairName = (ids: string[]) => ids.map(id => names.get(id) ?? t('a3.profile.unknownSkill')).join(' + ')
  const showAll = { zh: '查看全部组合', en: 'All combinations', fr: 'Toutes les combinaisons' }[lang]
  return <section className="panel mc-pairs"><h2>{t('market.combos')}</h2>
    {pairs.length === 0 ? <p>{t('market.noRepeatedPairs')}</p> : <>
      <div className="compare-scroll"><table className="market-table">
        <thead><tr><th>{t('market.pair')}</th><th>{t('market.col.jobsMentioning')}</th><th>{t('market.col.rate')}</th></tr></thead>
        <tbody>{pairs.slice(0, expanded ? pairs.length : 5).map(({ids, n, d}) => <tr key={JSON.stringify(ids)}>
          <th scope="row">{pairName(ids)}</th><td>{n}/{d}</td><td>{formatPercent(n/d)}</td>
        </tr>)}</tbody></table></div>
      {pairs.length > 5 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {t(expanded ? 'overview.less' : 'overview.more')} ({pairs.length})</button>}
      {pairs.length > 5 && <ReadMore label={showAll + ' (' + pairs.length + ')'} title={t('market.combos')}>
        <PairList pairs={pairs} pairName={pairName}/>
      </ReadMore>}
    </>}
  </section>
}

function PairList({ pairs, pairName }: { pairs: ReturnType<typeof skillPairs>; pairName: (ids: string[]) => string }) {
  const { t, lang } = useLanguage()
  const [query, setQuery] = useState('')
  const entries = useMemo(() => pairs.map(pair => ({ ...pair, name: pairName(pair.ids) })), [pairs, pairName])
  const matches = entries.filter(({ name }) => name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  return <>
    <label className="mc-pair-search">
      {{ zh: '搜索技能', en: 'Search skills', fr: 'Rechercher une compétence' }[lang]}
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    <p className="note">{t('market.col.jobsMentioning')} · {t('market.col.rate')}</p>
    <p role="status">{t('catalog.results', { count: matches.length })}</p>
    <ul className="mc-pair-list">
      {matches.map(({ ids, name, n, d }) => <li key={JSON.stringify(ids)}>
        <strong>{name}</strong><span>{formatPercent(n/d)}<small>{n} / {d}</small></span>
      </li>)}
    </ul>
  </>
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
        {top.length ? <div className="compare-scroll mc-scroll" tabIndex={0} role="region" aria-label={t(category === 'technical' ? 'trends.topTechnical' : 'trends.topSoft')}><table className="market-table">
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
      {!compact && <FilterPanel filter={filter} onChange={next => setParams(explicitRange(serializeFilter(next), next), { replace: true })} bundle={bundle} timeline />}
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
