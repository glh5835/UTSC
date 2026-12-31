import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import type { Skill } from '../../data/types'
import { display } from '../overview/model'
import type { SkillCategory } from './compareCharts'
import type { SkillStat } from './stats'
import { percent, useRanking } from './useRanking'
import './compareCharts.css'
import './skillChart.css'

/** Skills shown as rings above the ranked bars. */
const PODIUM = 3

/**
 * One selection's skills as a ranking: rings for the first three, bars for the
 * rest. Every skill links to its learning resources and shows its count.
 */
export function SkillChart({ rows, skills, category, d, drawing }: {
  /** Mentioned skills only, most mentioned first. */
  rows: SkillStat[]
  skills: Skill[]
  category: SkillCategory
  d: number
  /** A new value draws the ranking again from zero. */
  drawing: number
}) {
  const { t } = useLanguage()
  const target = useRanking<HTMLDivElement>(drawing, JSON.stringify(rows))
  const labels = new Map(skills.map(skill => [skill.skill_id, skill.label]))
  const items = rows.map(({ skillId, n, rate: value }) => {
    const name = display(labels.get(skillId) ?? t('a3.profile.unknownSkill')), rate = value ?? 0
    return {
      id: skillId, name, n, rate,
      // Skills with the same count share a rank.
      rank: 1 + rows.filter(row => row.n > n).length,
      link: {
        to: '/resources?' + new URLSearchParams({ q: name }),
        'aria-label': `${t('overview.learn')} ${name} · ${n}/${d} · ${percent(rate)}`,
      },
    }
  })
  return <div ref={target} className="market-ranking" data-color={category === 'technical' ? 1 : 3}>
    <ul className="market-podium">{items.slice(0, PODIUM).map(({ id, name, n, rate, rank, link }) =>
      <li key={id} data-skill={id}><Link {...link}>
        <svg viewBox="0 0 136 136" aria-hidden="true">
          <circle className="cc-ring-track" cx="68" cy="68" r="58" />
          <circle className="cc-ring" cx="68" cy="68" r="58" transform="rotate(-90 68 68)"
            pathLength="100" strokeDasharray={`${rate * 100} 100`} data-grow="ring" />
          <text x="68" y="77" textAnchor="middle" data-rate={rate}>{percent(rate)}</text>
        </svg>
        <span className="market-name"><span className="market-rank">{rank}</span> {name}</span>
        <span className="market-fraction">{n}/{d}</span>
      </Link></li>)}</ul>
    {items.length > PODIUM && <ul className="market-bars">{items.slice(PODIUM).map(({ id, name, n, rate, rank, link }) =>
      <li key={id} data-skill={id}><Link {...link}>
        <span className="market-rank">{rank}</span>
        <span className="market-name">{name}</span>
        <span className="bar-track" aria-hidden="true">
          <span className="bar-fill" style={{ width: rate * 100 + '%' }} data-grow="bar" />
        </span>
        <span className="market-fraction">{n}/{d}</span>
        <strong aria-hidden="true" data-rate={rate}>{percent(rate)}</strong>
      </Link></li>)}</ul>}
    <p className="note">{t('market.skillRankNote')}</p>
  </div>
}
