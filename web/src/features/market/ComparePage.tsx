import { useResultMotion } from '../../components/useResultMotion'
import { useCompact } from '../../components/Pocket'
import type { Skill, UtscBundle } from '../../data/types'
import { useMemo, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { labelFor, ROLE_LABELS } from '../../data/labels'
import { CANONICAL_ROLE_IDS, type CanonicalRoleId } from './criteria'
import { formatPercent, SMALL_SAMPLE_THRESHOLD, type RoleComparisonRow } from './stats'
import { skillBars, type SkillBars, type SkillCategory } from './compareCharts'
import { CompareChart } from './CompareChart'
import { legacyMarketDestination } from './marketViews'
/**
 * A2 role comparison (/compare). Selects two or more of the canonical
 * roles and compares skill mention rates under the SAME area/level/date
 * filter. Every row uses that role's own sample (F) and its own analyzable
 * description count (D) as denominator — never a shared market-wide one.
 *
 * The shared filter (area/level/date) lives in the URL exactly as on
 * /market; the selected roles live in the `compare` parameter. The role
 * dimension of the shared filter is intentionally not offered here.
 * Without a `compare` parameter the page opens on the roles with the most
 * usable descriptions; an empty one means the student cleared the choice.
 */

const CATEGORIES = [
  { id: 'technical', tab: 'compare.techTab', heading: 'compare.techHeading' },
  { id: 'soft', tab: 'compare.softTab', heading: 'compare.softHeading' },
] as const

function ComparisonTable({ title, groups, rows, skills }: {
  title: string; groups: SkillBars[]; rows: RoleComparisonRow[]; skills: Skill[]
}) {
  const { t, lang } = useLanguage()
  const results = useResultMotion<HTMLDivElement>(rows)
  return (
    <div ref={results} className="compare-scroll mc-scroll" tabIndex={0} role="region" aria-label={title}>
      <table className="market-table compare-table">
        <thead>
          <tr>
            <th scope="col">{t('compare.col.metric')}</th>
            {rows.map((row) => (
              <th scope="col" key={row.roleId}>
                {labelFor(ROLE_LABELS, row.roleId, lang)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{t('compare.row.sample')}</th>
            {rows.map((row) => (
              <td className="num" key={row.roleId}>
                {row.stats.f > 0 ? row.stats.f : <span className="muted">{t('market.noRoleRecords')}</span>}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">{t('compare.row.analyzable')}</th>
            {rows.map((row) => (
              <td className="num" key={row.roleId}>{row.stats.d}</td>
            ))}
          </tr>
          {groups.map(({ skillId, bars }) => (
            <tr key={skillId}>
              <th scope="row">{skills.find(skill => skill.skill_id === skillId)?.label ?? t('a3.profile.unknownSkill')}</th>
              {bars.map(({ roleId, n, d, rate }) => (
                <td className="num" key={roleId}>
                  {d === 0 ? (
                    <span className="muted">{t('market.noAnalyzableDataShort')}</span>
                  ) : (
                    n ? `${n}/${d} · ${formatPercent(rate)}` : `0/${d}`
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Technical and soft skills share one panel. Every tab press draws the chart again. */
export function ComparisonPanel({ rows, skills, revision }: { rows: RoleComparisonRow[]; skills: Skill[]; revision: string }) {
  const { t } = useLanguage()
  const [category, setCategory] = useState<SkillCategory>('technical')
  const [presses, setPresses] = useState(0)
  const groups = useMemo(() => skillBars(rows, category), [rows, category])
  const title = t(CATEGORIES.find(entry => entry.id === category)!.heading)
  const smallSample = rows.some((row) => row.stats.d > 0 && row.stats.d < SMALL_SAMPLE_THRESHOLD)
  return (
    <section className="panel cc-panel" aria-labelledby="compare-chart-heading">
      <div className="cc-tabs" role="group" aria-label={t('nav.compare')}>
        {CATEGORIES.map(({ id, tab }) => <button key={id} type="button" aria-pressed={id === category}
          onClick={() => { setCategory(id); setPresses(presses + 1) }}>{t(tab)}</button>)}
      </div>
      <h2 id="compare-chart-heading">{title}</h2>
      {rows.every((row) => row.stats.d === 0) ? <p className="empty-state">{t('market.noAnalyzableData')}</p> : <>
        {smallSample ? (
          <p className="banner banner-warn" role="status">
            {t('compare.smallSampleNote', { threshold: SMALL_SAMPLE_THRESHOLD })}
          </p>
        ) : null}
        {groups.length === 0 ? <p className="empty-state">{t('market.noneMentioned')}</p>
          : <CompareChart drawing={revision + '#' + presses} {...{ rows, groups, skills, title }} />}
        <details>
          <summary>{t('compare.fullTable')}</summary>
          <ComparisonTable {...{ title, groups, rows, skills }} />
          <p className="note">{t('compare.note')}</p>
        </details>
      </>}
    </section>
  )
}


export function ComparisonRoles({ selected, onToggle }: {
  selected: CanonicalRoleId[]; onToggle: (id: CanonicalRoleId) => void
}) {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  if (compact) return null
  return <section className="panel market-choice-panel mc-roles" aria-labelledby="compare-roles-heading">
    <h2 id="compare-roles-heading">{t('compare.pickHeading')}</h2>
    <p className="note">{t('compare.pickNote')}</p>
    <div className="market-option-row">
      {CANONICAL_ROLE_IDS.map(roleId =>
        <label key={roleId} className="market-option">
          <input type="checkbox" checked={selected.includes(roleId)} onChange={() => onToggle(roleId)} />
          <span className="market-option-copy"><span className="market-option-name">{labelFor(ROLE_LABELS, roleId, lang)}</span></span>
        </label>
      )}
    </div>
  </section>
}

export function ComparisonResults({ bundle, selected, rows, revision }: {
  bundle: UtscBundle; selected: CanonicalRoleId[]; rows: RoleComparisonRow[]; revision: string
}) {
  const { t } = useLanguage()
  if (!bundle.market_jobs.length) return <p className="empty-state" role="status">{t('market.emptyPackage')}</p>
  if (selected.length < 2) return <p className="empty-state" role="status">{t('compare.pickMore')}</p>
  if (rows.every(row => row.stats.f === 0)) return <p className="empty-state" role="status">{t('market.noMatchingJobs')}</p>
  return <ComparisonPanel rows={rows} skills={bundle.skills} revision={revision} />
}

/** Legacy path remains a replace-only alias, including an explicit empty compare. */
export function ComparePage() {
  const { search, hash, state } = useLocation()
  return <Navigate replace to={legacyMarketDestination(search, 'compare') + hash} state={state} />
}

export function LegacyJobsPage() {
  const { search, hash, state } = useLocation()
  return <Navigate replace to={legacyMarketDestination(search, 'roles') + hash} state={state} />
}
