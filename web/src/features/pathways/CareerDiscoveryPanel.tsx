import { useMemo, useState } from 'react'
import type { UtscBundle } from '../../data/types'
import {
  EMPTY_FILTER,
  type CanonicalRoleId,
  type MarketFilter,
} from '../market/criteria'
import {
  discoverCareers,
  MIN_ROLE_SAMPLE,
  type SkillCategory,
} from './skillCombinations'

interface CareerDiscoveryPanelProps {
  bundle: UtscBundle
  category: SkillCategory
  selectedSkills: string[]
  filter?: MarketFilter
  lang: string
  skillName: (id: string) => string
  roleName: (id: CanonicalRoleId) => string
  onExploreRole: (id: CanonicalRoleId) => void
}

export function CareerDiscoveryPanel({
  bundle,
  category,
  selectedSkills,
  filter = EMPTY_FILTER,
  lang,
  skillName,
  roleName,
  onExploreRole,
}: CareerDiscoveryPanelProps) {
  const [showAll, setShowAll] = useState(false)
  const [expandedRole, setExpandedRole] =
    useState<CanonicalRoleId | null>(null)

  const text = (
    en: string,
    zh: string,
    fr: string,
  ) => {
    if (lang.startsWith('zh')) return zh
    if (lang.startsWith('fr')) return fr
    return en
  }

  const percent = (value: number | null) =>
    value === null
      ? '—'
      : `${(value * 100).toFixed(1)}%`

  const selected = useMemo(
    () => [...new Set(selectedSkills)],
    [selectedSkills],
  )

  const results = useMemo(
    () =>
      discoverCareers(
        bundle,
        category,
        selected,
        filter,
      ),
    [bundle, category, selected, filter],
  )

  const readyResults = results.filter(
    (row) => row.status === 'ready',
  )

  const unavailableResults = results.filter(
    (row) => row.status !== 'ready',
  )

  const visibleResults = showAll
    ? readyResults
    : readyResults.slice(0, 5)

  return (
    <section
      className="sx-panel sx-career-discovery"
      aria-labelledby="sx-career-title"
    >
      <header className="sx-panel-header">
        <div>
          <span className="sx-eyebrow">
            {text(
              'CAREER DISCOVERY',
              '职业探索',
              'EXPLORATION DE CARRIÈRE',
            )}
          </span>

          <h2 id="sx-career-title">
            {text(
              'Where could your skills take you?',
              '你的技能可以带你走向哪些职业？',
              'Où vos compétences peuvent-elles vous mener ?',
            )}
          </h2>

          <p className="sx-panel-description">
            {text(
              'Explore how your selected skills appear across different career directions.',
              '探索你选择的技能在不同职业方向中的共同出现情况。',
              'Explorez la présence de vos compétences dans différents domaines professionnels.',
            )}
          </p>
        </div>
      </header>

      {selected.length === 0 ? (
        <div className="sx-empty-state">
          <h3>
            {text(
              'Start with your skills',
              '从你的技能开始',
              'Commencez par vos compétences',
            )}
          </h3>

          <p>
            {text(
              'Select at least one skill to explore related career directions.',
              '至少选择一项技能，开始探索相关职业方向。',
              'Sélectionnez au moins une compétence.',
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="sx-selected-skills">
            {selected.map((id) => (
              <span
                key={id}
                className="sx-skill-chip sx-skill-chip-active"
              >
                {skillName(id)}
              </span>
            ))}
          </div>

          {readyResults.length === 0 ? (
            <div className="sx-empty-state">
              <h3>
                {text(
                  'Not enough data yet',
                  '暂时没有足够的数据',
                  'Données insuffisantes',
                )}
              </h3>

              <p>
                {text(
                  'No career currently has enough publishable data for this selection.',
                  '目前没有职业方向具备足够的可展示数据来分析这组技能。',
                  'Aucun domaine ne dispose actuellement de données suffisantes pour cette sélection.',
                )}
              </p>
            </div>
          ) : (
            <div className="sx-career-list">
              {visibleResults.map((row, index) => {
                const expanded =
                  expandedRole === row.roleId

                return (
                  <article
                    key={row.roleId}
                    className={`sx-career-card ${
                      expanded ? 'is-expanded' : ''
                    }`}
                  >
                    <div className="sx-career-card-header">
                      <div className="sx-career-identity">
                        <span className="sx-rank">
                          {String(index + 1).padStart(
                            2,
                            '0',
                          )}
                        </span>

                        <div>
                          <h3>
                            {roleName(row.roleId)}
                          </h3>

                          <span className="sx-sample-label">
                            {text(
                              `${row.d} analyzable postings`,
                              `${row.d} 个可分析岗位`,
                              `${row.d} offres analysables`,
                            )}
                          </span>
                        </div>
                      </div>

                    </div>
                    <div className="sx-frequency-comparison">
                      {row.skillCounts.map(skill => <div className="sx-frequency-row" key={skill.id}>
                        <div className="sx-frequency-label"><span>{skillName(skill.id)}</span><strong>{skill.n} / {row.d}</strong></div>
                        <div className="sx-bar-track"><div key={`${skill.id}:${skill.n}:${row.d}`} className={`sx-bar-fill sx-${category}`} style={{width: `${skill.rate * 100}%`}} /></div>
                      </div>)}
                    </div>
                    <div className="sx-career-actions">
                      <button
                        type="button"
                        className="sx-detail-button"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedRole(
                            expanded
                              ? null
                              : row.roleId,
                          )
                        }
                      >
                        {expanded
                          ? text(
                              'Hide details',
                              '收起详情',
                              'Masquer les détails',
                            )
                          : text(
                              'View details',
                              '查看详情',
                              'Voir les détails',
                            )}

                        <span aria-hidden="true">
                          {expanded ? ' −' : ' +'}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="sx-primary-button sx-magnetic-button"
                        onClick={() =>
                          onExploreRole(row.roleId)
                        }
                      >
                        {text(
                          'Explore career',
                          '探索这个职业',
                          'Explorer ce métier',
                        )}

                        <span aria-hidden="true">
                          {' →'}
                        </span>
                      </button>
                    </div>

                    {expanded && (
                      <div className="sx-career-details">
                        <h4>
                          {text(
                            'Skill overlap breakdown',
                            '技能重合分布',
                            'Répartition des compétences',
                          )}
                        </h4>

                        {row.skillCounts.map(skill => <div key={skill.id} className="sx-breakdown-row"><span>{skillName(skill.id)}</span><span>{skill.n} / {row.d}</span><strong>{percent(skill.rate)}</strong></div>)}
                        <p className="sx-detail-note">
                          {text(
                            'Each bar measures one skill’s frequency in postings, not personal career suitability.',
                            '每条横条表示单项技能在岗位中的出现率，不代表个人职业匹配度。',
                            'Chaque barre indique la fréquence d’une compétence, pas votre aptitude professionnelle.',
                          )}
                        </p>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}

          {readyResults.length > 5 && (
            <button
              type="button"
              className="sx-show-all-button"
              aria-expanded={showAll}
              onClick={() =>
                setShowAll((current) => !current)
              }
            >
              {showAll
                ? text(
                    'Show top 5',
                    '仅显示前五个',
                    'Afficher les 5 premiers',
                  )
                : text(
                    `Show all ${readyResults.length} careers`,
                    `查看全部 ${readyResults.length} 个职业`,
                    `Afficher les ${readyResults.length} métiers`,
                  )}
            </button>
          )}

          {unavailableResults.length > 0 && (
            <details className="sx-unavailable-careers">
              <summary>
                {text(
                  `Limited data · ${unavailableResults.length} careers`,
                  `数据有限 · ${unavailableResults.length} 个职业`,
                  `Données limitées · ${unavailableResults.length} métiers`,
                )}
              </summary>

              <div className="sx-unavailable-list">
                {unavailableResults.map((row) => (
                  <div
                    key={row.roleId}
                    className="sx-unavailable-row"
                  >
                    <div>
                      <strong>
                        {roleName(row.roleId)}
                      </strong>

                      <span className="sx-sample-label">
                        {text(
                          `${row.d} analyzable postings`,
                          `${row.d} 个可分析岗位`,
                          `${row.d} offres analysables`,
                        )}
                      </span>
                    </div>

                    <span className="sx-status-badge">
                      {row.status === 'insufficient'
                        ? text(
                            'Collecting data',
                            '数据积累中',
                            'Collecte en cours',
                          )
                        : text(
                            'Limited observations',
                            '部分样本过少',
                            'Observations limitées',
                          )}
                    </span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}

      <footer className="sx-statistical-note">
        {text(
          `Each career requires at least ${MIN_ROLE_SAMPLE} analyzable postings. Careers are ordered by mean selected-skill frequency. Skill overlap does not predict employment outcomes or career suitability.`,
          `每个职业至少需要 ${MIN_ROLE_SAMPLE} 个可分析岗位。职业按所选技能平均出现率排序。技能重合不代表就业概率或职业适合程度。`,
          `Chaque métier nécessite au moins ${MIN_ROLE_SAMPLE} offres analysables. Les métiers sont classés par fréquence moyenne des compétences sélectionnées. Le chevauchement des compétences ne prédit pas les résultats professionnels.`,
        )}
      </footer>
    </section>
  )
}