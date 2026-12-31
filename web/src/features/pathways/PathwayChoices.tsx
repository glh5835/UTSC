import { useId, type ReactNode } from 'react'
import { useCompact } from '../../components/Pocket'
import { labelFor, ROLE_LABELS } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import type { RoleSkillOverview } from '../../lib/recommend'
import { roleOptions, type CanonicalRoleId } from '../market/criteria'
import { formatPercent } from '../market/stats'
import './pathwayChoices.css'

export function PathwayRole({ role, onChange }: {
  role: CanonicalRoleId | null
  onChange: (id: CanonicalRoleId) => void
}) {
  const { t, lang } = useLanguage()
  const name = useId()
  const compact = useCompact()
  if (compact) return <select className="pw-role-picker" aria-label={t('a4.pathways.roleHeading')}
    value={role ?? ''} onChange={event => onChange(event.target.value as CanonicalRoleId)}>
    <option disabled value="">{{ zh: '选择岗位方向', en: 'Choose a role', fr: 'Choisir un métier' }[lang]}</option>
    {roleOptions(role ? [role] : []).map(id => <option key={id} value={id}>{labelFor(ROLE_LABELS, id, lang)}</option>)}
  </select>
  return <div className="pw-role-options" role="radiogroup" aria-label={t('a4.pathways.roleHeading')}>
    {roleOptions(role ? [role] : []).map(id => <label key={id}>
      <input type="radio" name={name} checked={role === id} onChange={() => onChange(id)} />
      {labelFor(ROLE_LABELS, id, lang)}
    </label>)}
  </div>
}

export function PathwaySkills({ overview, targets, toggle, confirmation }: {
  overview: RoleSkillOverview
  targets: string[]
  toggle: (skillId: string) => void
  confirmation?: (skillId: string) => ReactNode
}) {
  const { t } = useLanguage()
  const compact = useCompact()
  const rows = overview.rows.filter(({ stat }) => stat.n > 0)
  const target = (id: string, name: string) => <label className="pw-target">
    <input type="checkbox" checked={targets.includes(id)} onChange={() => toggle(id)}
      aria-label={t('a4.pathways.targetToggle', { skill: name })} />
    {t(targets.includes(id) ? 'a4.pathways.targetOn' : 'a4.pathways.targetOff')}
  </label>
  if (compact) return <>
    <p className="note">{t('a4.pathways.colMentioning')} · {t('market.col.rate')}</p>
    <ul className="pw-skills" aria-label={t('a4.pathways.skillsHeading')}>
      {rows.map(({ skill, stat }) => <li key={skill.skill_id}>
        <div><strong>{skill.label}</strong>
          <small>{stat.n}/{overview.d} · {formatPercent(stat.rate)}</small>
        </div>
        {target(skill.skill_id, skill.label)}
        {confirmation && <div className="pw-confirmation">{confirmation(skill.skill_id)}</div>}
      </li>)}
    </ul>
  </>
  return <div className="compare-scroll">
    <table className="market-table">
      <caption className="sr-only-sm">{t('a4.pathways.skillsHeading')}</caption>
      <thead><tr>
        <th scope="col">{t('a4.pathways.colSkill')}</th>
        <th scope="col">{t('a4.pathways.colMentioning')}</th>
        <th scope="col">{t('market.col.rate')}</th>
        {confirmation && <th scope="col">{t('a4.pathways.colConfirmState')}</th>}
        <th scope="col">{t('a4.pathways.colTarget')}</th>
      </tr></thead>
      <tbody>{rows.map(({ skill, stat }) => <tr key={skill.skill_id}>
        <th scope="row">{skill.label}</th>
        <td className="num">{stat.n}/{overview.d}</td>
        <td className="num">{formatPercent(stat.rate)}</td>
        {confirmation && <td>{confirmation(skill.skill_id)}</td>}
        <td>{target(skill.skill_id, skill.label)}</td>
      </tr>)}</tbody>
    </table>
  </div>
}
