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

  function segmentColor(matched: number) {
    if (matched === 0) return '#e2e8f0'

    if (matched === selected.length) {
      return '#6366f1'
    }

    const strength = matched / selected.length

    return `rgba(99, 102, 241, ${
      0.2 + strength * 0.65
    })`
  }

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

          <div className="sx-career-legend">
            {Array.from(
              { length: selected.length + 1 },
              (_, matched) => (
                <span
                  key={matched}
                  className="sx-legend-item"
                >
                  <span
                    className="sx-legend-dot"
                    style={{
                      background: segmentColor(matched),
                    }}
                  />

                  {matched === selected.length
                    ? text(
                        'All selected skills',
                        '全部所选技能',
                        'Toutes les compétences',
                      )
                    : text(
                        `${matched} of ${selected.length}`,
                        `${matched}/${selected.length} 项技能`,
                        `${matched} sur ${selected.length}`,
                      )}
                </span>
              ),
            )}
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

                      <div className="sx-career-rate">
                        <strong>
                          {percent(row.fullRate)}
                        </strong>

                        <span>
                          {text(
                            'Full overlap',
                            '完整技能重合',
                            'Correspondance complète',
                          )}
                        </span>
                      </div>
                    </div>

                    <div
                      className="sx-overlap-bar"
                      role="img"
                      aria-label={row.distribution
                        .map(
                          (segment) =>
                            `${segment.matchedSkills}/${selected.length}: ${percent(segment.rate)}`,
                        )
                        .join(', ')}
                    >
                      {row.distribution.map(
                        (segment) => (
                          <div
                            key={segment.matchedSkills}
                            className="sx-overlap-segment"
                            style={{
                              width: `${
                                (segment.rate ?? 0) * 100
                              }%`,
                              background: segmentColor(
                                segment.matchedSkills,
                              ),
                            }}
                            title={`${segment.matchedSkills}/${selected.length}: ${percent(segment.rate)}`}
                          >
                            {(segment.rate ?? 0) >=
                            0.15
                              ? percent(segment.rate)
                              : null}
                          </div>
                        ),
                      )}
                    </div>

                    <div className="sx-career-summary">
                      <span>
                        {text(
                          'At least one selected skill',
                          '至少出现一项所选技能',
                          'Au moins une compétence',
                        )}

                        <strong>
                          {' '}
                          {percent(row.anyRate)}
                        </strong>
                      </span>

                      <span>
                        {row.fullCount}/{row.d}
                      </span>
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

                        {row.distribution.map(
                          (segment) => (
                            <div
                              key={segment.matchedSkills}
                              className="sx-breakdown-row"
                            >
                              <span>
                                {segment.matchedSkills}/
                                {selected.length}{' '}
                                {text(
                                  'skills',
                                  '项技能',
                                  'compétences',
                                )}
                              </span>

                              <span>
                                {segment.n ?? '—'}
                                {' / '}
                                {row.d}
                              </span>

                              <strong>
                                {percent(segment.rate)}
                              </strong>
                            </div>
                          ),
                        )}

                        <p className="sx-detail-note">
                          {text(
                            'Full overlap measures postings mentioning all selected skills, not your overall suitability for this career.',
                            '完整技能重合表示同时提及全部所选技能的岗位比例，不代表你与该职业的整体匹配程度。',
                            'La correspondance complète mesure les offres mentionnant toutes les compétences sélectionnées, et non votre aptitude globale.',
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
          `Each career requires at least ${MIN_ROLE_SAMPLE} analyzable postings. Small groups may be suppressed. Skill overlap does not predict employment outcomes or career suitability.`,
          `每个职业至少需要 ${MIN_ROLE_SAMPLE} 个可分析岗位。过小的样本分组可能不予展示。技能重合不代表就业概率或职业适合程度。`,
          `Chaque métier nécessite au moins ${MIN_ROLE_SAMPLE} offres analysables. Les petits groupes peuvent être masqués. Le chevauchement des compétences ne prédit pas les résultats professionnels.`,
        )}
      </footer>
    </section>
  )
}