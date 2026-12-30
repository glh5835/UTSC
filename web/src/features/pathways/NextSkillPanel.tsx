import { useMemo, useState } from 'react'
import type { UtscBundle } from '../../data/types'
import {
  EMPTY_FILTER,
  type CanonicalRoleId,
  type MarketFilter,
} from '../market/criteria'
import {
  getSkillSample,
  getNextSkills,
  MIN_ROLE_SAMPLE,
  MIN_COMBINATION_COUNT,
  type SkillCategory,
} from './skillCombinations'

interface NextSkillPanelProps {
  bundle: UtscBundle
  roleId: CanonicalRoleId
  category: SkillCategory
  selectedSkills: string[]
  onSelectedSkillsChange: (ids: string[]) => void
  onExploreResources: (skillId: string) => void
  onToggleTarget: (skillId: string) => void
  confirmedSkillIds?: string[]
  targetSkillIds?: string[]
  filter?: MarketFilter
  lang?: string
}

export function NextSkillPanel({
  bundle,
  roleId,
  category,
  selectedSkills,
  onSelectedSkillsChange,
  onExploreResources,
  onToggleTarget,
  confirmedSkillIds = [],
  targetSkillIds = [],
  filter = EMPTY_FILTER,
  lang = 'en',
}: NextSkillPanelProps) {
  const [search, setSearch] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const text = (en: string, zh: string, fr: string) =>
    lang.startsWith('zh') ? zh : lang.startsWith('fr') ? fr : en

  const percent = (value: number) =>
    `${(value * 100).toFixed(1)}%`

  const skillLabels = useMemo(
    () =>
      new Map(
        bundle.skills.map((skill) => [
          skill.skill_id,
          skill.label,
        ]),
      ),
    [bundle.skills],
  )

  const label = (id: string) => skillLabels.get(id) ?? id

  const availableSkills = useMemo(
    () =>
      bundle.skills
        .filter((skill) => skill.category === category)
        .sort((a, b) => a.label.localeCompare(b.label)),
    [bundle.skills, category],
  )

  const categoryIds = useMemo(
    () => new Set(availableSkills.map((skill) => skill.skill_id)),
    [availableSkills],
  )

  const activeSelected = useMemo(
    () =>
      [...new Set(selectedSkills)].filter(
        (id) => categoryIds.has(id),
      ),
    [selectedSkills, categoryIds],
  )

  const sample = useMemo(
    () => getSkillSample(bundle, roleId, filter),
    [bundle, roleId, filter],
  )

  const conditionalCount = useMemo(() => {
    if (activeSelected.length === 0) return 0

    return sample.jobs.filter((job) => {
      const skills = new Set([
        ...job.technical_skill_ids,
        ...job.soft_skill_ids,
      ])

      return activeSelected.every((id) => skills.has(id))
    }).length
  }, [sample.jobs, activeSelected])

  const recommendations = useMemo(
    () =>
      getNextSkills(
        bundle,
        roleId,
        category,
        activeSelected,
        filter,
        5,
      ),
    [bundle, roleId, category, activeSelected, filter],
  )

  const visibleSkills = availableSkills.filter((skill) =>
    skill.label.toLowerCase().includes(search.toLowerCase()),
  )

  function toggleSkill(id: string) {
    const next = activeSelected.includes(id)
      ? activeSelected.filter((value) => value !== id)
      : [...activeSelected, id]

    onSelectedSkillsChange(next)
    setExpandedId(null)
  }

  function clearSelection() {
    onSelectedSkillsChange([])
    setExpandedId(null)
  }

  return (
    <section
      id="sx-next-skills"
      className="sx-panel sx-next-panel"
    >
      <header className="sx-panel-header">
        <div className="sx-eyebrow">
          {text(
            '02 / PERSONAL EXPLORATION',
            '02 / 个性化探索',
            '02 / EXPLORATION PERSONNELLE',
          )}
        </div>

        <h2>
          {text(
            'What to learn next',
            '下一步学什么？',
            'Quoi apprendre ensuite ?',
          )}
        </h2>

        <p>
          {text(
            'Select skills you already know, or explore a hypothetical combination.',
            '选择已经掌握的技能，或探索一个感兴趣的技能组合。',
            'Sélectionnez vos compétences ou explorez une combinaison hypothétique.',
          )}
        </p>
      </header>

      <div className="sx-selection-box">
        <div className="sx-filter-heading">
          <strong>
            {text(
              'Selected skills',
              '已选技能',
              'Compétences sélectionnées',
            )}
            {' · '}
            {activeSelected.length}
          </strong>

          <button
            type="button"
            className="sx-text-button"
            onClick={clearSelection}
          >
            {text(
              'Clear selection',
              '清空选择',
              'Effacer la sélection',
            )}
          </button>
        </div>

        <div className="sx-selected-skills">
          {activeSelected.length === 0 ? (
            <span className="sx-helper">
              {text(
                'Choose a skill to start exploring.',
                '选择一个技能开始探索。',
                'Choisissez une compétence pour commencer.',
              )}
            </span>
          ) : (
            activeSelected.map((id) => (
              <button
                type="button"
                key={id}
                className="sx-chip is-selected"
                onClick={() => toggleSkill(id)}
                aria-label={text(
                  `Remove ${label(id)}`,
                  `移除 ${label(id)}`,
                  `Retirer ${label(id)}`,
                )}
              >
                {label(id)}
                <span aria-hidden="true"> ×</span>
              </button>
            ))
          )}
        </div>

        {availableSkills.length > 12 && (
          <input
          className="sx-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={text(
            'Find a skill...',
            '搜索技能...',
            'Rechercher une compétence...',
          )}
          aria-label={text(
            'Find a skill',
            '搜索技能',
            'Rechercher une compétence',
          )}
        />
        )}

        <div className="sx-chip-list">
          {visibleSkills.map((skill) => {
            const active = activeSelected.includes(skill.skill_id)
            const confirmed = confirmedSkillIds.includes(skill.skill_id)

            return (
              <button
                key={skill.skill_id}
                type="button"
                aria-pressed={active}
                className={`sx-chip ${
                  active ? 'is-selected' : ''
                } ${confirmed ? 'is-confirmed' : ''}`}
                onClick={() => toggleSkill(skill.skill_id)}
              >
                {active ? '✓ ' : '+ '}
                {skill.label}

                {confirmed && (
                  <span className="sx-confirmed-badge">
                    {text('Known', '已掌握', 'Acquise')}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {activeSelected.length === 0 ? (
        <div className="sx-empty-state" role="status">
          <span className="sx-empty-icon">✧</span>

          <h3>
            {text(
              'Start with what you know',
              '从已有技能出发',
              'Commencez par vos acquis',
            )}
          </h3>

          <p>
            {text(
              'Select one or more skills to discover what frequently appears alongside them.',
              '选择一个或多个技能，探索招聘岗位中经常与它们共同出现的其他技能。',
              'Sélectionnez des compétences pour découvrir celles qui leur sont fréquemment associées.',
            )}
          </p>
        </div>
      ) : sample.d < MIN_ROLE_SAMPLE ? (
        <div className="sx-empty-state" role="status">
          <h3>
            {text(
              'Data is still growing',
              '数据积累中',
              'Données en cours de collecte',
            )}
          </h3>

          <p>
            {text(
              `${sample.d} analyzable postings available. At least ${MIN_ROLE_SAMPLE} are required.`,
              `当前有 ${sample.d} 个可分析岗位，至少需要 ${MIN_ROLE_SAMPLE} 个。`,
              `${sample.d} offres analysables disponibles. Un minimum de ${MIN_ROLE_SAMPLE} est requis.`,
            )}
          </p>
        </div>
      ) : recommendations.length === 0 ? (
        <div className="sx-empty-state" role="status">
          <h3>
            {text(
              'No additional skills to display',
              '暂无其他可展示的技能',
              'Aucune compétence supplémentaire à afficher',
            )}
          </h3>

          <p>
            {text(
              `Additional skills must appear in at least ${MIN_COMBINATION_COUNT} matching postings.`,
              `其他技能至少需要在 ${MIN_COMBINATION_COUNT} 个匹配岗位中出现。`,
              `Les compétences supplémentaires doivent apparaître dans au moins ${MIN_COMBINATION_COUNT} offres correspondantes.`,
            )}
          </p>
        </div>
      ) : (
        <div className="sx-learning-journey">
          {recommendations[0]?.basis === 'popular' && <p className="sx-helper" role="status">{text('No combination reaches five postings. Showing popular skills instead.', '组合不足五次，改为展示职业热门技能。', 'Aucune combinaison n’atteint cinq offres. Compétences fréquentes affichées.')}</p>}
          <div className="sx-journey-summary">
            <span className="sx-eyebrow">
              {text(
                'YOUR EXPLORATION',
                '你的探索路径',
                'VOTRE EXPLORATION',
              )}
            </span>

            <div className="sx-journey-skills">
              {activeSelected.map((id) => (
                <span key={id} className="sx-journey-chip">
                  {label(id)}
                </span>
              ))}

              <span className="sx-journey-arrow" aria-hidden="true">
                →
              </span>

              <span className="sx-journey-question">?</span>
            </div>

            <p>
              {conditionalCount < MIN_COMBINATION_COUNT ? text(
                `Fewer than ${MIN_COMBINATION_COUNT} of ${sample.d} analyzable postings contain all selected skills.`,
                `${sample.d} 个可分析岗位中，同时包含全部已选技能的少于 ${MIN_COMBINATION_COUNT} 个。`,
                `Moins de ${MIN_COMBINATION_COUNT} offres sur ${sample.d} contiennent toutes les compétences sélectionnées.`,
              ) : text(
                `${conditionalCount} of ${sample.d} analyzable postings contain all selected skills.`,
                `${sample.d} 个可分析岗位中，有 ${conditionalCount} 个同时包含全部已选技能。`,
                `${conditionalCount} offres sur ${sample.d} contiennent toutes les compétences sélectionnées.`,
              )}
            </p>
          </div>

          <div className="sx-ranking-heading">
            <h3>
              {text(
                'Explore your next skill',
                '探索下一项技能',
                'Explorez votre prochaine compétence',
              )}
            </h3>

            <span>TOP {recommendations.length}</span>
          </div>

          <div className="sx-next-card-list">
            {recommendations.map((row, index) => {
              const expanded = expandedId === row.id
              const isTarget = targetSkillIds.includes(row.id)
              const confirmed = confirmedSkillIds.includes(row.id)

              return (
                <article
                  key={row.id}
                  className={`sx-next-card ${
                    expanded ? 'is-expanded' : ''
                  }`}
                >
                  <div className="sx-next-card-header">
                    <div className="sx-next-title">
                      <span className="sx-rank-number">
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <h3>{label(row.id)}</h3>

                      {confirmed && (
                        <span className="sx-confirmed-badge">
                          {text('Known', '已掌握', 'Acquise')}
                        </span>
                      )}
                    </div>

                    <span className="sx-lift-badge">{row.basis === 'popular' ? text('Popular skill', '热门技能', 'Compétence fréquente') : text('Co-occurrence', '共同出现', 'Cooccurrence')}</span>
                  </div>

                  <div className="sx-frequency-comparison">
                    <div className="sx-frequency-row">
                      <div className="sx-frequency-label">
                        <span>
                          {row.basis === 'popular' ? text('Overall frequency', '职业整体出现率', 'Fréquence globale') : text(
                            'With your selected skills',
                            '与已选技能共同出现',
                            'Avec vos compétences sélectionnées',
                          )}
                        </span>

                        <strong>
                          {percent(row.rate)}
                        </strong>
                      </div>

                      <div className="sx-bar-track">
                        <div
                          className={`sx-bar-fill sx-${category}`}
                          style={{
                            width: `${row.rate * 100}%`,
                          }}
                        />
                      </div>

                      <small>
                        {row.n} / {row.d}{' '}
                        {text(
                          'analyzable postings',
                          '个可分析岗位',
                          'offres analysables',
                        )}
                      </small>
                    </div>

                    {row.basis === 'joint' && <div className="sx-frequency-row">
                      <div className="sx-frequency-label">
                        <span>
                          {text(
                            'Overall frequency',
                            '职业整体出现率',
                            'Fréquence globale',
                          )}
                        </span>

                        <strong>
                          {percent(row.overallRate)}
                        </strong>
                      </div>

                      <div className="sx-bar-track">
                        <div
                          className="sx-baseline-fill"
                          style={{
                            width: `${row.overallRate * 100}%`,
                          }}
                        />
                      </div>
                    </div>}
                  </div>

                  <button
                    type="button"
                    className="sx-text-button sx-insight-toggle"
                    aria-expanded={expanded}
                    onClick={() =>
                      setExpandedId(expanded ? null : row.id)
                    }
                  >
                    {text(
                      'Understand this connection',
                      '了解这项技能关联',
                      'Comprendre cette association',
                    )}
                    {expanded ? ' −' : ' +'}
                  </button>

                  {expanded && (
                    <div className="sx-insight-box">
                      <p>{row.basis === 'joint' ? text(
                        `${row.n} of ${row.d} analyzable postings mention ${[...activeSelected, row.id].map(label).join(', ')} together.`,
                        `${row.d} 个可分析岗位中，${row.n} 个同时提及 ${[...activeSelected, row.id].map(label).join('、')}。`,
                        `${row.n} offres sur ${row.d} mentionnent ensemble ${[...activeSelected, row.id].map(label).join(', ')}.`,
                      ) : text('No additional combination reaches five postings. This is an overall popular skill, not a co-occurrence recommendation.', '没有其他组合达到五次，以下为职业热门技能，而非共同出现推荐。', 'Aucune combinaison supplémentaire n’atteint cinq offres. Cette compétence est fréquente dans le métier.')}</p>
                    </div>
                  )}

                  <div className="sx-card-actions">
                    <button
                      type="button"
                      className="sx-primary-button sx-magnetic"
                      onClick={() => onExploreResources(row.id)}
                    >
                      {text(
                        'Explore resources',
                        '探索学习资源',
                        'Explorer les ressources',
                      )}
                      <span aria-hidden="true"> →</span>
                    </button>

                    <button
                      type="button"
                      className={`sx-secondary-button ${
                        isTarget ? 'is-saved' : ''
                      }`}
                      aria-pressed={isTarget}
                      onClick={() => onToggleTarget(row.id)}
                    >
                      {isTarget
                        ? text(
                            '✓ Learning target',
                            '✓ 已选为学习目标',
                            '✓ Objectif choisi',
                          )
                        : text(
                            '+ Set as learning target',
                            '+ 选为学习目标',
                            '+ Choisir comme objectif',
                          )}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      )}

      <footer className="sx-statistical-note">
        {text(
          'This is a co-occurrence exploration, not a prescribed learning sequence or a prediction of employment outcomes.',
          '本功能用于探索技能之间的共同出现关系，不代表规定的学习顺序，也不预测就业结果。',
          'Cette exploration porte sur la cooccurrence, et non sur un ordre d’apprentissage obligatoire ou une prédiction d’emploi.',
        )}
      </footer>
    </section>
  )
}