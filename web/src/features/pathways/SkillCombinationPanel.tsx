import { useMemo, useState } from 'react'
import type { UtscBundle } from '../../data/types'
import {
  EMPTY_FILTER,
  type CanonicalRoleId,
  type MarketFilter,
} from '../market/criteria'
import {
  getSkillSample,
  getSkillCombinations,
  MIN_ROLE_SAMPLE,
  MIN_COMBINATION_COUNT,
  type SkillCategory,
  type CombinationSize,
} from './skillCombinations'

interface SkillCombinationPanelProps {
  bundle: UtscBundle
  roleId: CanonicalRoleId
  category: SkillCategory
  onExploreCombination: (ids: string[]) => void
  filter?: MarketFilter
  lang?: string
}

export function SkillCombinationPanel({
  bundle,
  roleId,
  category,
  onExploreCombination,
  filter = EMPTY_FILTER,
  lang = 'en',
}: SkillCombinationPanelProps) {
  const [size, setSize] = useState<CombinationSize>(2)
  const [requiredSkills, setRequiredSkills] = useState<string[]>([])
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [view, setView] = useState<'rank' | 'network'>('rank')
  const [search, setSearch] = useState('')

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

  const sample = useMemo(
    () => getSkillSample(bundle, roleId, filter),
    [bundle, roleId, filter],
  )

  const availableSkills = useMemo(
    () =>
      bundle.skills
        .filter((skill) => skill.category === category)
        .sort((a, b) => a.label.localeCompare(b.label)),
    [bundle.skills, category],
  )

  const activeRequired = requiredSkills.filter((id) =>
    availableSkills.some((skill) => skill.skill_id === id),
  )

  const rows = useMemo(
    () =>
      getSkillCombinations(
        bundle,
        roleId,
        category,
        size,
        requiredSkills,
        filter,
        5,
      ),
    [bundle, roleId, category, size, requiredSkills, filter],
  )

  const visibleSkills = availableSkills.filter((skill) =>
    skill.label.toLowerCase().includes(search.toLowerCase()),
  )


  function changeSize(next: CombinationSize) {
    setSize(next)
    setRequiredSkills([])
    setExpandedKey(null)
  }

  function toggleSkill(id: string) {
    setRequiredSkills((previous) => {
      if (previous.includes(id)) {
        return previous.filter((value) => value !== id)
      }

      if (previous.length >= size) {
        return previous
      }

      return [...previous, id]
    })

    setExpandedKey(null)
  }

  return (
    <section className="sx-panel sx-combination-panel">
      <header className="sx-panel-header">
        <div className="sx-eyebrow">
          {text(
            '01 / SKILL COMBINATIONS',
            '01 / 技能组合',
            '01 / COMBINAISONS DE COMPÉTENCES',
          )}
        </div>

        <h2>
          {text(
            'Skills that work together',
            '哪些技能经常一起出现？',
            'Les compétences qui vont ensemble',
          )}
        </h2>

        <p>
          {text(
            'Discover the most common skill combinations in this career direction.',
            '探索当前职业方向中最常见的技能组合。',
            'Découvrez les combinaisons les plus fréquentes dans cette profession.',
          )}
        </p>

        <div className="sx-sample-badge">
          <span className="sx-status-dot" />
          {sample.d}{' '}
          {text(
            'analyzable postings',
            '个可分析岗位',
            'offres analysables',
          )}
        </div>
            </header>

      <div className="sx-control-grid">

    <div className="sx-control-group">
    <span className="sx-control-label">
      {text('Combination size', '组合大小', 'Taille de combinaison')}
    </span>

          <div className="sx-segmented">
            <button
              type="button"
              aria-pressed={size === 2}
              className={size === 2 ? 'is-active' : ''}
              onClick={() => changeSize(2)}
            >
              {text('2 skills', '两项技能', '2 compétences')}
            </button>

            <button
              type="button"
              aria-pressed={size === 3}
              className={size === 3 ? 'is-active' : ''}
              onClick={() => changeSize(3)}
            >
              {text('3 skills', '三项技能', '3 compétences')}
            </button>
          </div>
        </div>
      </div>

      <div className="sx-skill-filter">
        <div className="sx-filter-heading">
          <strong>
            {text('Filter by skills', '按技能筛选', 'Filtrer par compétence')}
          </strong>

          <button
            type="button"
            className="sx-text-button"
            onClick={() => {
              setRequiredSkills([])
              setExpandedKey(null)
            }}
          >
            {text('Clear selection', '清空选择', 'Effacer la sélection')}
          </button>
        </div>

        <p className="sx-helper">
          {text(
            'Show combinations containing all selected skills.',
            '仅显示包含所有已选技能的组合。',
            'Afficher les combinaisons contenant toutes les compétences sélectionnées.',
          )}
        </p>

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
            const active = activeRequired.includes(skill.skill_id)

            return (
              <button
                key={skill.skill_id}
                type="button"
                aria-pressed={active}
                disabled={!active && activeRequired.length >= size}
                className={`sx-chip ${active ? 'is-selected' : ''}`}
                onClick={() => toggleSkill(skill.skill_id)}
              >
                {active ? '✓ ' : '+ '}
                {skill.label}
              </button>
            )
          })}
        </div>
      </div>

      {sample.d < MIN_ROLE_SAMPLE ? (
        <div className="sx-empty-state" role="status">
          <span className="sx-empty-icon">◷</span>

          <h3>
            {text(
              'Data is still growing',
              '数据积累中',
              'Données en cours de collecte',
            )}
          </h3>

          <p>
            {text(
              `This direction has ${sample.d} analyzable postings. At least ${MIN_ROLE_SAMPLE} are required.`,
              `当前方向有 ${sample.d} 个可分析岗位，至少需要 ${MIN_ROLE_SAMPLE} 个才能展示统计结果。`,
              `Cette profession compte ${sample.d} offres analysables. Un minimum de ${MIN_ROLE_SAMPLE} est requis.`,
            )}
          </p>

          <div className="sx-progress-track">
            <div
              className="sx-progress-fill"
              style={{
                width: `${Math.min(
                  100,
                  (sample.d / MIN_ROLE_SAMPLE) * 100,
                )}%`,
              }}
            />
          </div>

          <small>
            {sample.d} / {MIN_ROLE_SAMPLE}
          </small>
        </div>
      ) : rows.length === 0 ? (
        <div className="sx-empty-state" role="status">
          <h3>
            {text(
              'No matching combinations',
              '暂无符合条件的组合',
              'Aucune combinaison correspondante',
            )}
          </h3>

          <p>
            {text(
              `Each displayed combination must appear in at least ${MIN_COMBINATION_COUNT} postings.`,
              `每个展示的组合至少需要在 ${MIN_COMBINATION_COUNT} 个岗位中共同出现。`,
              `Chaque combinaison doit apparaître dans au moins ${MIN_COMBINATION_COUNT} offres.`,
            )}
          </p>
        </div>
      ) : (
        <div className="sx-ranking">
          <div className="sx-segmented" role="group" aria-label={text('Visualization', '可视化', 'Visualisation')}>
            <button type="button" aria-pressed={view === 'rank'} onClick={() => setView('rank')}>{text('Ranking view', '排名视图', 'Classement')}</button>
            <button type="button" aria-pressed={view === 'network'} onClick={() => setView('network')}>{text('Network view', '网络视图', 'Réseau')}</button>
          </div>
          {view === 'network' && <div className="sx-network" aria-label={text('Combination network', '组合网络', 'Réseau de combinaisons')}>
            {rows.map(row => {
              const key = JSON.stringify([roleId, category, size, row.ids])
              return <button type="button" className="sx-network-edge" key={key} aria-pressed={expandedKey === key} onClick={() => setExpandedKey(expandedKey === key ? null : key)}>
                <span className="sx-network-nodes">{row.ids.map((id, i) => <span key={id}>{i > 0 && <span aria-hidden="true" className="sx-network-link">—</span>}<span className="sx-network-node">{label(id)}</span></span>)}</span>
                <strong>{percent(row.rate)}</strong><small>{row.n} / {row.d}</small>
              </button>
            })}
          </div>}

          <div className="sx-ranking-heading">
            <h3>
              {text(
                'Top skill combinations',
                '热门技能组合',
                'Principales combinaisons',
              )}
            </h3>

            <span>TOP {rows.length}</span>
          </div>

          {rows.map((row, index) => {
            const key = JSON.stringify([
              roleId,
              category,
              size,
              row.ids,
            ])

            const expanded = expandedKey === key

            return (
              <article
                key={key}
                className={`sx-combination-card ${
                  expanded ? 'is-expanded' : ''
                }`}
              >
                <button
                  type="button"
                  className="sx-ranking-row"
                  aria-expanded={expanded}
                  onClick={() =>
                    setExpandedKey(expanded ? null : key)
                  }
                >
                  <div className="sx-ranking-main">
                    <span className="sx-rank-number">
                      {String(index + 1).padStart(2, '0')}
                    </span>

                    <div className="sx-ranking-content">
                      <div className="sx-combination-name">
                        {row.ids.map((id, position) => (
                          <span key={id}>
                            {position > 0 && (
                              <span className="sx-plus"> + </span>
                            )}
                            {label(id)}
                          </span>
                        ))}
                      </div>

                      <div className="sx-bar-track" key={`${roleId}:${category}:${size}:${requiredSkills.join(',')}:${row.n}:${row.d}`}>
                        <div
                          className={`sx-bar-fill sx-${category}`}
                          style={{
                            width: `${row.rate * 100}%`,
                          }}
                        />
                      </div>

                      <div className="sx-ranking-count">
                        {row.n} / {row.d}{' '}
                        {text('postings', '个岗位', 'offres')}
                      </div>
                    </div>

                    <div className="sx-ranking-value">
                      <strong>{percent(row.rate)}</strong>
                      <span aria-hidden="true">
                        {expanded ? '−' : '+'}
                      </span>
                    </div>
                  </div>
                </button>

                {expanded && (
                  <div className="sx-combination-details">
                    <div className="sx-metric-grid">
                      <div className="sx-metric">
                        <span>
                          {text(
                            'Joint frequency',
                            '共同出现率',
                            'Fréquence conjointe',
                          )}
                        </span>
                        <strong>{percent(row.rate)}</strong>
                        <small>{row.n} / {row.d}</small>
                      </div>

                      <div className="sx-metric">
                        <span>Lift</span>
                        <strong>
                          {row.lift === null
                            ? '—'
                            : `${row.lift.toFixed(2)}×`}
                        </strong>
                        <small>
                          {text(
                            'Compared with independence',
                            '相对于独立出现的基准',
                            'Par rapport à l’indépendance',
                          )}
                        </small>
                      </div>
                    </div>

                    <div className="sx-individual-rates">
                      <strong>
                        {text(
                          'Individual frequency',
                          '单项技能出现率',
                          'Fréquence individuelle',
                        )}
                      </strong>

                      {row.ids.map((id, position) => {
                        const rate = row.individualRates[position]

                        return (
                          <div
                            className="sx-individual-row"
                            key={id}
                          >
                            <span>{label(id)}</span>

                            <div className="sx-mini-track">
                              <div
                                className="sx-mini-fill"
                                style={{
                                  width: `${(rate ?? 0) * 100}%`,
                                }}
                              />
                            </div>

                            <strong>
                              {rate === undefined
                                ? '—'
                                : percent(rate)}
                            </strong>
                          </div>
                        )
                      })}
                    </div>

                    <button
                      type="button"
                      className="sx-primary-button sx-magnetic"
                      onClick={() =>
                        onExploreCombination([...row.ids])
                      }
                    >
                      {text(
                        'Explore this combination',
                        '探索此技能组合',
                        'Explorer cette combinaison',
                      )}
                      <span aria-hidden="true"> →</span>
                    </button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      <footer className="sx-statistical-note">
        {text(
          'Co-occurrence describes skills mentioned together in job postings. It does not represent hiring probability or a required learning order.',
          '技能共同出现率反映招聘描述中同时提及的技能，不代表录用概率，也不代表必须遵循的学习顺序。',
          'La cooccurrence décrit les compétences mentionnées ensemble dans les offres. Elle ne représente ni une probabilité d’embauche ni un ordre d’apprentissage obligatoire.',
        )}
      </footer>
    </section>
  )
}