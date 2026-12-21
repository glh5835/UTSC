import { useState } from 'react'
import { Link } from 'react-router-dom'
import { labelFor, ROLE_LABELS } from '../../data/labels'
import type { UtscBundle } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { formatPercent, SMALL_SAMPLE_THRESHOLD } from '../market/stats'
import { FiveDayDigest } from '../market/TrendsPage'
import type { OverviewData } from './model'

export function Week({ data, demo }: { data: OverviewData; demo: boolean }) {
  const { t, lang } = useLanguage()
  const { week: w } = data
  const leader = w.leaders.length === 1 ? labelFor(ROLE_LABELS,w.leaders[0],lang)
    : w.leaders.length ? w.leaders.length + ' · ' + t('overview.tie') : '—'
  return <section className="ov-week">
    <div className="ov-line"><h2>{t(demo ? 'overview.demoWeek' : w.lagging ? 'overview.latest' : 'overview.week')}</h2>
      <Link to={'/market?from='+w.from+'&to='+w.to} aria-label={t('overview.weekInfo')} title={t('overview.weekInfo')}>
        {w.from.slice(5)} – {w.to.slice(5)} <span aria-hidden="true">→</span>
      </Link>
    </div>
    <dl>
      <div><dt>{t('overview.posted')}</dt><dd>{!w.covered && !w.posted ? '—' : w.posted}</dd></div>
      <div><dt>{t('overview.intern')}</dt><dd>{!w.covered && !w.internships ? '—' : w.internships}</dd></div>
      <div><dt>{t('overview.top')}</dt><dd>{leader}</dd></div>
    </dl>
    {w.lagging && <p>{t('overview.delay')} {w.posting_to}</p>}
    {!w.covered && <p>{t('overview.partial')}</p>}
  </section>
}

function SkillList({ data, kind }: { data: OverviewData; kind: 'technical' | 'soft' }) {
  const { t } = useLanguage()
  const [open,setOpen] = useState(false)
  const rows = data.stats[kind].filter(r => r.n > 0)
  return <section className="ov-skills">
    <h3>{t(kind === 'technical' ? 'overview.tech' : 'overview.soft')}</h3>
    {!rows.length && <p>{t(data.stats.d ? 'market.noneMentioned' : 'market.noAnalyzableData')}</p>}
    {rows.slice(0,open ? rows.length : 5).map(row => <Link key={row.skillId}
      to={'/resources?'+new URLSearchParams({q:data.skillName(row.skillId)})}
      aria-label={t('overview.learn')+' '+data.skillName(row.skillId)+' · '+row.n+'/'+data.stats.d}>
      <span>{data.skillName(row.skillId)}</span>
      <span className="ov-track"><i style={{width:(row.rate! * 100)+'%'}}/></span>
      <b>{row.rate! < .0005 ? '<0.1%' : formatPercent(row.rate)}</b>
    </Link>)}
    {rows.length > 5 && <button aria-expanded={open} onClick={() => setOpen(!open)}>
      {t(open ? 'overview.less' : 'overview.more')} ({rows.length})</button>}
  </section>
}

export function Market({ data, bundle }: { data: OverviewData; bundle: UtscBundle }) {
  const { t,lang } = useLanguage()
  const { stats, roleDistribution, pairs, filter, skillName } = data
  return <section className="ov-market">
    <div className="ov-line"><h2>{t('nav.market')}</h2><Link to="/market">{t('overview.all')} →</Link></div>
    <p className="ov-meta">{t('overview.period')} · {filter.postedFrom} – {filter.postedTo}<br/>
      {t('overview.updated')} · {new Date(bundle.manifest.generated_at).toISOString().slice(0,16).replace('T',' ')} UTC</p>
    {bundle.manifest.posting_from && bundle.manifest.posting_to && <p className="ov-meta">{t('overview.coverage')} · {bundle.manifest.posting_from} – {bundle.manifest.posting_to}</p>}
    <div className="ov-roles">
      <h3>{t('overview.roles')} · {stats.f} {t('overview.sample')}</h3>
      <p>{t('overview.scope')}</p>
      <p>{t('overview.ratio')} · {stats.d}/{stats.f}</p>
      <ul>{roleDistribution.map(row => <li key={row.roleId}>
        {labelFor(ROLE_LABELS,row.roleId,lang)}<b>{row.d}/{row.count}</b>
      </li>)}</ul>
    </div>
    <p className="ov-meta">{t('overview.basis')} · n = {stats.d}</p>
    {stats.d > 0 && stats.d < SMALL_SAMPLE_THRESHOLD && <p className="ov-caution">{t('overview.small')}</p>}
    <div className="ov-skill-grid"><SkillList data={data} kind="technical"/><SkillList data={data} kind="soft"/></div>
    {pairs.length > 0 && <section className="ov-pairs"><h3>{t('overview.pairs')}</h3>
      {pairs.slice(0,3).map(pair => <p key={JSON.stringify(pair.ids)}>{pair.ids.map(skillName).join(' + ')}<b>{pair.n}/{pair.d}</b></p>)}
    </section>}
    {data.months.length > 1 && <section className="ov-months">
      <h3>{t('trends.posted')}</h3>
      {data.months.map(({month,stats: m}) => <p key={month}>{month}
        <span className="ov-track"><i style={{width:(100*m.f/Math.max(...data.months.map(item => item.stats.f)))+'%'}}/></span>
        <b>{m.f}</b></p>)}
      <p className="ov-meta">{t('overview.observed')}</p>
    </section>}
    <Link className="ov-trend" to="/trends">{t('overview.trends')} →</Link>
    <details className="ov-fold"><summary>{t('digest.title')}</summary><FiveDayDigest bundle={bundle}/></details>
  </section>
}