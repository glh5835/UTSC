import { Link } from 'react-router-dom'
import { isSearchedRole, type CanonicalRoleId } from './criteria'
import { useLanguage } from '../../i18n/LanguageContext'
import { labelFor, ROLE_LABELS } from '../../data/labels'
import { SMALL_SAMPLE_THRESHOLD, type MarketOverview, type MarketStats } from './stats'
import type { SkillCategory } from './compareCharts'
import { SkillChart } from './SkillChart'
import type { UtscBundle } from '../../data/types'

export function MarketRoleDistribution({ overview, selected, roleLink }: {
  overview: MarketOverview
  selected: CanonicalRoleId[]
  roleLink: (role: CanonicalRoleId) => string
}) {
  const { t, lang } = useLanguage()
  const count = overview.roleDistribution.reduce((sum, row) => sum + row.count, 0)
  const retired = overview.roleDistribution.filter(row => !isSearchedRole(row.roleId) && row.count)
  const older = retired.reduce((sum, row) => sum + row.count, 0)
  return <section className="panel market-roles" aria-labelledby="market-roles-heading">
    <div className="market-report-title">
      <h2 id="market-roles-heading" tabIndex={-1}>{t('overview.roles')}</h2>
      <span>{count.toLocaleString(lang)} {lang === 'zh' && '个'}{t('overview.sample')}</span>
    </div>
    <ul>{overview.roleDistribution.filter(row => isSearchedRole(row.roleId)).map(({roleId, count, d}) => {
      const name = labelFor(ROLE_LABELS, roleId, lang)
      return <li key={roleId} data-selected={selected.includes(roleId)}>
        {count ? <Link data-market-role={roleId} to={roleLink(roleId)} title={t('market.distributionKey')}
          aria-label={name + ' · ' + t('market.distributionKey') + ' ' + d + '/' + count + ' · ' + t('overview.tech')}>
          <span>{name}</span><strong>{d}/{count}</strong><span aria-hidden="true">›</span>
        </Link> : <div><span>{name}</span><span>{t('market.noRoleRecords')}</span></div>}
      </li>
    })}</ul>
    {older > 0 && <p className="note">{t('market.retiredRoles', { count: older,
      roles: retired.map(row => labelFor(ROLE_LABELS, row.roleId, lang)).join(lang === 'zh' ? '、' : ', ') })}</p>}
  </section>
}

export function MarketSkillStatsPanel({ stats, skills, category, drawing = 0 }: {
  stats: MarketStats
  skills: UtscBundle['skills']
  category: SkillCategory
  /** A new value draws the ranking again from zero. */
  drawing?: number
}) {
  const { t } = useLanguage()
  const rows = stats[category].filter(row => row.n > 0)
  return <section className="panel cc-panel market-skills" data-category={category} aria-labelledby="market-skill-title">
    <div className="market-report-title">
      <h2 id="market-skill-title">{t(category === 'technical' ? 'overview.tech' : 'overview.soft')}</h2>
      {stats.d > 0 && <span>{t('overview.basis', { count: stats.d })}</span>}
    </div>
    {!stats.d ? <p className="empty-state">{t('market.noAnalyzableData')}</p>
      : !rows.length ? <p>{t('market.noneMentioned')}</p> : <>
        {stats.d < SMALL_SAMPLE_THRESHOLD && <p className="market-caution">{t('overview.small')}</p>}
        <SkillChart key={category} {...{ rows, skills, category }} d={stats.d} drawing={drawing} />
      </>}
  </section>
}
