import { useMemo, useState } from 'react'
import { ReadMore } from '../../components/Surface'
import { useLanguage } from '../../i18n/LanguageContext'
import type { UtscBundle } from '../../data/types'
import { formalJobs, type MarketFilter } from './criteria'
import { skillPairs } from './marketHistory'
import { formatPercent } from './stats'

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
