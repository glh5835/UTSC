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
  MIN_CONDITIONAL_SAMPLE,
  MIN_COMBINATION_COUNT,
  type SkillCategory,
} from './skillCombinations'

interface NextSkillPanelProps {
  bundle: UtscBundle
  roleId: CanonicalRoleId
  category: SkillCategory
  selectedSkills: string[]
  onCategoryChange: (category: SkillCategory) => void
  onSelectedSkillsChange: (ids: string[]) => void
  onExploreResources: (skillId: string) => void
  onAddToPlan: (skillId: string) => void
  confirmedSkillIds?: string[]
  plannedSkillIds?: string[]
  filter?: MarketFilter
  lang?: string
}

export function NextSkillPanel({
  bundle,
  roleId,
  category,
  selectedSkills,
  onCategoryChange,
  onSelectedSkillsChange,
  onExploreResources,
  onAddToPlan,
  confirmedSkillIds = [],
  plannedSkillIds = [],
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

  function changeCategory(next: SkillCategory) {
    if (next === category) return

    onCategoryChange(next)
    onSelectedSkillsChange([])
    setExpandedId(null)
    setSearch('')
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

      <div className="sx-segmented">
        <button
          type="button"
          aria-pressed={category === 'technical'}
          className={category === 'technical' ? 'is-active' : ''}
          onClick={() => changeCategory('technical')}
        >
          {text(
            'Technical skills',
            '技术技能',
            'Compétences techniques',
          )}
        </button>

        <button
          type="button"
          aria-pressed={category === 'soft'}
          className={category === 'soft' ? 'is-active' : ''}
          onClick={() => changeCategory('soft')}
        >
          {text(
            'Soft skills',
            '软技能',
            'Compétences humaines',
          )}
        </button>
      </div>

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
      ) : conditionalCount < MIN_CONDITIONAL_SAMPLE ? (
        <div className="sx-empty-state" role="status">
          <span className="sx-empty-icon">◷</span>

          <h3>
            {text(
              'Not enough matching postings',
              '匹配样本不足',
              'Échantillon correspondant insuffisant',
            )}
          </h3>

          <p>
            {text(
              `${conditionalCount} postings contain all your selected skills. At least ${MIN_CONDITIONAL_SAMPLE} are needed for conditional analysis.`,
              `有 ${conditionalCount} 个岗位同时包含你选择的全部技能，条件分析至少需要 ${MIN_CONDITIONAL_SAMPLE} 个匹配岗位。`,
              `${conditionalCount} offres contiennent toutes les compétences sélectionnées. Un minimum de ${MIN_CONDITIONAL_SAMPLE} est requis.`,
            )}
          </p>

          <div className="sx-progress-track">
            <div
              className="sx-progress-fill"
              style={{
                width: `${Math.min(
                  100,
                  (conditionalCount / MIN_CONDITIONAL_SAMPLE) * 100,
                )}%`,
              }}
            />
          </div>

          <small>
            {conditionalCount} / {MIN_CONDITIONAL_SAMPLE}
          </small>

          <p className="sx-helper">
            {text(
              'Try exploring fewer skills.',
              '可以尝试减少同时选择的技能数量。',
              'Essayez de sélectionner moins de compétences.',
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
              {text(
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
              const planned = plannedSkillIds.includes(row.id)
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

                    <span className="sx-lift-badge">
                      {row.lift.toFixed(2)}× Lift
                    </span>
                  </div>

                  <div className="sx-frequency-comparison">
                    <div className="sx-frequency-row">
                      <div className="sx-frequency-label">
                        <span>
                          {text(
                            'With your selected skills',
                            '与已选技能共同出现',
                            'Avec vos compétences sélectionnées',
                          )}
                        </span>

                        <strong>
                          {percent(row.conditionalRate)}
                        </strong>
                      </div>

                      <div className="sx-bar-track">
                        <div
                          className={`sx-bar-fill sx-${category}`}
                          style={{
                            width: `${row.conditionalRate * 100}%`,
                          }}
                        />
                      </div>

                      <small>
                        {row.n} / {row.d}{' '}
                        {text(
                          'matching postings',
                          '个匹配岗位',
                          'offres correspondantes',
                        )}
                      </small>
                    </div>

                    <div className="sx-frequency-row">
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
                    </div>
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
                      <strong>
                        Lift · {row.lift.toFixed(2)}×
                      </strong>

                      <p>
                        {text(
                          `${label(row.id)} appears in ${percent(row.conditionalRate)} of postings containing all your selected skills, compared with ${percent(row.overallRate)} across this career direction.`,
                          `在包含全部已选技能的岗位中，${label(row.id)} 的出现率为 ${percent(row.conditionalRate)}，而该职业方向的整体出现率为 ${percent(row.overallRate)}。`,
                          `${label(row.id)} apparaît dans ${percent(row.conditionalRate)} des offres correspondantes, contre ${percent(row.overallRate)} dans cette profession.`,
                        )}
                      </p>

                      <small>
                        {text(
                          'Lift compares conditional frequency with overall frequency. It measures association, not causation.',
                          'Lift 是条件出现率与整体出现率的比值，衡量关联而非因果关系。',
                          'Le lift compare la fréquence conditionnelle à la fréquence globale. Il mesure une association, pas une causalité.',
                        )}
                      </small>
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
                        planned ? 'is-saved' : ''
                      }`}
                      disabled={planned}
                      onClick={() => onAddToPlan(row.id)}
                    >
                      {planned
                        ? text(
                            '✓ Added to plan',
                            '✓ 已加入计划',
                            '✓ Ajoutée au plan',
                          )
                        : text(
                            '+ Add to my plan',
                            '+ 加入学习计划',
                            '+ Ajouter à mon plan',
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