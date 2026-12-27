import { Link } from 'react-router-dom'
import type { CanonicalRoleId } from './criteria'
import { display } from '../overview/model'
import { useLanguage } from '../../i18n/LanguageContext'
import { labelFor, ROLE_LABELS } from '../../data/labels'
import { formatPercent, SMALL_SAMPLE_THRESHOLD, type MarketOverview, type MarketStats } from './stats'
import type { UtscBundle } from '../../data/types'

export function MarketRoleDistribution({ overview, selected, roleLink }: {
  overview: MarketOverview
  selected: CanonicalRoleId[]
  roleLink: (role: CanonicalRoleId) => string
}) {
  const { t, lang } = useLanguage()
  const count = overview.roleDistribution.reduce((sum, row) => sum + row.count, 0)
  return <section className="panel market-roles" aria-labelledby="market-roles-heading">
    <div className="market-report-title">
      <h2 id="market-roles-heading" tabIndex={-1}>{t('overview.roles')}</h2>
      <span>{count.toLocaleString(lang)} {lang === 'zh' && '个'}{t('overview.sample')}</span>
    </div>
    <ul>{overview.roleDistribution.map(({roleId, count, d}) => {
      const name = labelFor(ROLE_LABELS, roleId, lang)
      return <li key={roleId} data-selected={selected.includes(roleId)}>
        {count ? <Link data-market-role={roleId} to={roleLink(roleId)} title={t('market.distributionKey')}
          aria-label={name + ' · ' + t('market.distributionKey') + ' ' + d + '/' + count + ' · ' + t('overview.tech')}>
          <span>{name}</span><strong>{d}/{count}</strong><span aria-hidden="true">›</span>
        </Link> : <div><span>{name}</span><span>{t('market.noRoleRecords')}</span></div>}
      </li>
    })}</ul>
  </section>
}

export function MarketSkillStatsPanel({ stats, skills, category }: {
  stats: MarketStats
  skills: UtscBundle['skills']
  category: 'technical' | 'soft'
}) {
  const { t } = useLanguage()
  const rows = stats[category].filter(row => row.n > 0)
  const names = new Map(skills.map(skill => [skill.skill_id, skill.label]))
  return <section className="panel market-skills" data-category={category} aria-labelledby="market-skill-title">
    <div className="market-report-title">
      <h2 id="market-skill-title">{t(category === 'technical' ? 'overview.tech' : 'overview.soft')}</h2>
      {stats.d > 0 && <span>{t('overview.basis', { count: stats.d })}</span>}
    </div>
    {!stats.d ? <p className="empty-state">{t('market.noAnalyzableData')}</p>
      : !rows.length ? <p>{t('market.noneMentioned')}</p> : <>
        {stats.d < SMALL_SAMPLE_THRESHOLD && <p className="market-caution">{t('overview.small')}</p>}
        <ul>{rows.map(row => {
          const label = display(names.get(row.skillId) ?? t('a3.profile.unknownSkill'))
          const rate = formatPercent(row.rate)
          return <li key={row.skillId}>
            <Link to={'/resources?' + new URLSearchParams({ q: label })}
              aria-label={t('overview.learn') + ' ' + label + ' · ' + row.n + '/' + stats.d + ' · ' + rate}>
              <span>{label}</span>
              <span className="bar-track" aria-hidden="true">
                <span className="bar-fill" style={{ width: (row.rate ?? 0) * 100 + '%' }} />
              </span>
              <span className="market-fraction">{row.n}/{stats.d}</span>
              <strong>{rate}</strong>
            </Link>
          </li>
        })}</ul>
      </>}
  </section>
}
