import { useEffect, useMemo, useState } from 'react'
import type { UtscBundle } from '../../data/types'

import {
  CANONICAL_ROLE_IDS,
  roleOptions,
  EMPTY_FILTER,
  type CanonicalRoleId,
  type MarketFilter,
} from '../market/criteria'

import type { SkillCategory } from './skillCombinations'

import { SkillCombinationPanel } from './SkillCombinationPanel'
import { NextSkillPanel } from './NextSkillPanel'
import { CareerDiscoveryPanel } from './CareerDiscoveryPanel'

import './skillExploration.css'

type ExplorationMode = 'career' | 'skills'

interface SkillExplorationProps {
  bundle: UtscBundle
  roleId: CanonicalRoleId | null
  onRoleChange: (roleId: CanonicalRoleId) => void
  onExploreResources: (skillId: string) => void
  onToggleTarget: (skillId: string) => void
  roleName: (id: CanonicalRoleId) => string
  confirmedSkillIds?: string[]
  targetSkillIds?: string[]
  filter?: MarketFilter
  lang?: string
}

const EMPTY_SKILLS: string[] = []

export function SkillExploration({
  bundle,
  roleId,
  onRoleChange,
  onExploreResources,
  onToggleTarget,
  roleName,
  confirmedSkillIds = EMPTY_SKILLS,
  targetSkillIds = EMPTY_SKILLS,
  filter = EMPTY_FILTER,
  lang = 'en',
}: SkillExplorationProps) {
  const [mode, setMode] =
    useState<ExplorationMode>('career')

  const [category, setCategory] =
    useState<SkillCategory>('technical')

  const [technicalSelection, setTechnicalSelection] =
    useState<string[]>([])

  const [softSelection, setSoftSelection] =
    useState<string[]>([])

  const [initialized, setInitialized] =
    useState(false)

  const [search, setSearch] = useState('')
  const [showAllSkills, setShowAllSkills] = useState(false)


  const text = (
    en: string,
    zh: string,
    fr: string,
  ) =>
    lang.startsWith('zh')
      ? zh
      : lang.startsWith('fr')
        ? fr
        : en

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

  const skillName = (id: string) =>
    skillLabels.get(id) ?? id

  const technicalIds = useMemo(
    () =>
      new Set(
        bundle.skills
          .filter(
            (skill) => skill.category === 'technical',
          )
          .map((skill) => skill.skill_id),
      ),
    [bundle.skills],
  )

  const softIds = useMemo(
    () =>
      new Set(
        bundle.skills
          .filter(
            (skill) => skill.category === 'soft',
          )
          .map((skill) => skill.skill_id),
      ),
    [bundle.skills],
  )

  // Initialize from confirmed skills when available.
  // Confirmed skills are exploration inputs,
  // not automatically selected learning targets.

  useEffect(() => {
    if (
      initialized ||
      confirmedSkillIds.length === 0 ||
      bundle.skills.length === 0
    ) {
      return
    }

    setTechnicalSelection((current) => [
      ...new Set([
        ...current,
        ...confirmedSkillIds.filter((id) =>
          technicalIds.has(id),
        ),
      ]),
    ])

    setSoftSelection((current) => [
      ...new Set([
        ...current,
        ...confirmedSkillIds.filter((id) =>
          softIds.has(id),
        ),
      ]),
    ])

    setInitialized(true)
  }, [
    initialized,
    confirmedSkillIds,
    bundle.skills.length,
    technicalIds,
    softIds,
  ])

  const selectedSkills =
    category === 'technical'
      ? technicalSelection
      : softSelection

  const availableSkills = useMemo(
    () =>
      bundle.skills
        .filter(
          (skill) => skill.category === category,
        )
        .sort((a, b) =>
          a.label.localeCompare(b.label),
        ),
    [bundle.skills, category],
  )

  const normalizeSearch = (value: string) =>
    value.toLowerCase().replace(/\s+/g, '')

  const query = normalizeSearch(search)

  const matchingSkills = availableSkills.filter((skill) =>
    normalizeSearch(skill.label).includes(query),
  )

  const selectedOptions = availableSkills.filter((skill) =>
    selectedSkills.includes(skill.skill_id),
  )

  const unselectedMatches = matchingSkills.filter((skill) =>
    !selectedSkills.includes(skill.skill_id),
  )

  const visibleSkills = [
    ...selectedOptions,
    ...(query || showAllSkills
      ? unselectedMatches
      : unselectedMatches.slice(
          0,
          Math.max(0, 12 - selectedOptions.length),
        )),
  ]

  const canExpand =
    availableSkills.length > Math.max(12, selectedOptions.length)

  const confirmed = useMemo(
    () => new Set(confirmedSkillIds),
    [confirmedSkillIds],
  )

  function updateSelectedSkills(ids: string[]) {
    const allowed =
      category === 'technical'
        ? technicalIds
        : softIds

    const valid = [...new Set(ids)].filter(
      (id) => allowed.has(id),
    )

    if (category === 'technical') {
      setTechnicalSelection(valid)
    } else {
      setSoftSelection(valid)
    }
  }

  function changeCategory(next: SkillCategory) {
    setCategory(next)
    setSearch('')
    setShowAllSkills(false)
  }

  function toggleSkill(id: string) {
    const next = selectedSkills.includes(id)
      ? selectedSkills.filter(
          (current) => current !== id,
        )
      : [...selectedSkills, id]

    updateSelectedSkills(next)
  }

  function changeMode(next: ExplorationMode) {
    setMode(next)
  }

  function scrollToPanel(id: string) {
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({
        behavior: window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches
          ? 'auto'
          : 'smooth',
        block: 'start',
      })
    })
  }

  function exploreCombination(ids: string[]) {
    updateSelectedSkills(ids)
    setMode('career')
    scrollToPanel('sx-next-skill-section')
  }

  function exploreRole(id: CanonicalRoleId) {
    onRoleChange(id)
    setMode('career')
    scrollToPanel('sx-career-controls')
  }

  return (
    <div className="sx-exploration">

      {/* Exploration entry points */}

      <section className="sx-hero">
        <div className="sx-hero-content">

          <span className="sx-eyebrow">
            {text(
              'YOUR SKILLS, YOUR DIRECTION',
              '你的技能，你的方向',
              'VOS COMPÉTENCES, VOTRE DIRECTION',
            )}
          </span>

          <h2>
            {text(
              'Skills & Career Pathways',
              '技能组合与职业路径',
              'Compétences et parcours professionnels',
            )}
          </h2>

          <p>
            {text(
              'Explore how skills connect, discover what to learn next, and find career directions worth exploring.',
              '探索技能之间的联系，发现下一步可以学习什么，以及值得进一步了解的职业方向。',
              'Explorez les liens entre les compétences et découvrez de nouvelles pistes professionnelles.',
            )}
          </p>
        </div>

        <div
          className="sx-entry-grid"
          role="group"
          aria-label={text(
            'Exploration mode',
            '探索方式',
            'Mode d’exploration',
          )}
        >
          <button
            type="button"
            className={`sx-entry-card sx-entry-career ${
              mode === 'career' ? 'is-active' : ''
            }`}
            aria-pressed={mode === 'career'}
            onClick={() => changeMode('career')}
          >
            <span className="sx-entry-icon">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
              </svg>
            </span>

            <span className="sx-entry-copy">
              <strong>
                {text(
                  'Explore by career',
                  '从职业出发',
                  'Partir d’un métier',
                )}
              </strong>

              <span>
                {text(
                  'I have a career direction in mind.',
                  '我已经有感兴趣的职业方向。',
                  'J’ai une orientation professionnelle.',
                )}
              </span>
            </span>

            <span
              className="sx-entry-arrow"
              aria-hidden="true"
            >
              →
            </span>
          </button>

          <button
            type="button"
            className={`sx-entry-card sx-entry-skills ${
              mode === 'skills' ? 'is-active' : ''
            }`}
            aria-pressed={mode === 'skills'}
            onClick={() => changeMode('skills')}
          >
            <span className="sx-entry-icon">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect
                  x="3"
                  y="3"
                  width="7"
                  height="7"
                  rx="2"
                />
                <rect
                  x="14"
                  y="3"
                  width="7"
                  height="7"
                  rx="2"
                />
                <rect
                  x="3"
                  y="14"
                  width="7"
                  height="7"
                  rx="2"
                />
                <path d="M17.5 14v7M14 17.5h7" />
              </svg>
            </span>

            <span className="sx-entry-copy">
              <strong>
                {text(
                  'Explore by skills',
                  '从技能出发',
                  'Partir de vos compétences',
                )}
              </strong>

              <span>
                {text(
                  'I want to discover career directions.',
                  '我想根据已有技能探索职业方向。',
                  'Je souhaite découvrir des métiers.',
                )}
              </span>
            </span>

            <span
              className="sx-entry-arrow"
              aria-hidden="true"
            >
              →
            </span>
          </button>
        </div>
      </section>

      {mode === 'career' ? (
        <>

          {/* Shared career selector */}

          <section
            id="sx-career-controls"
            className="sx-controls"
          >
            <div className="sx-control-field">
              <label htmlFor="sx-role-select">
                {text(
                  'Career direction',
                  '职业方向',
                  'Orientation professionnelle',
                )}
              </label>

              <select
                id="sx-role-select"
                value={roleId ?? ''}
                onChange={(event) => {
                  const next = CANONICAL_ROLE_IDS.find(
                    (id) => id === event.target.value,
                  )

                  if (next) onRoleChange(next)
                }}
              >
                <option value="" disabled>
                  {text(
                    'Choose a career',
                    '选择职业方向',
                    'Choisir un métier',
                  )}
                </option>

                {roleOptions(roleId ? [roleId] : []).map((id) => (
                  <option key={id} value={id}>
                    {roleName(id)}
                  </option>
                ))}
              </select>
            </div>

            <div className="sx-control-field">
              <span className="sx-control-label">
                {text(
                  'Skill category',
                  '技能类别',
                  'Catégorie de compétences',
                )}
              </span>

              <div className="sx-segmented-control">
                <button
                  type="button"
                  aria-pressed={
                    category === 'technical'
                  }
                  className={
                    category === 'technical'
                      ? 'is-active'
                      : ''
                  }
                  onClick={() =>
                    changeCategory('technical')
                  }
                >
                  {text(
                    'Technical',
                    '技术技能',
                    'Techniques',
                  )}
                </button>

                <button
                  type="button"
                  aria-pressed={category === 'soft'}
                  className={
                    category === 'soft'
                      ? 'is-active'
                      : ''
                  }
                  onClick={() =>
                    changeCategory('soft')
                  }
                >
                  {text(
                    'Soft skills',
                    '软技能',
                    'Transversales',
                  )}
                </button>
              </div>
            </div>
          </section>

          {roleId ? (
            <div className="sx-panel-stack">

              {/* B1 — Skill combinations */}

              <SkillCombinationPanel
                key={`${roleId}:${category}`}
                bundle={bundle}
                roleId={roleId}
                category={category}
                onExploreCombination={
                  exploreCombination
                }
                filter={filter}
                lang={lang}
              />

              {/* B2 — Next skill exploration */}

              <div id="sx-next-skill-section">
                <NextSkillPanel
                  key={`${roleId}:${category}`}
                  bundle={bundle}
                  roleId={roleId}
                  category={category}
                  selectedSkills={selectedSkills}
                  onSelectedSkillsChange={
                    updateSelectedSkills
                  }
                  onExploreResources={
                    onExploreResources
                  }
                  onToggleTarget={onToggleTarget}
                  confirmedSkillIds={
                    confirmedSkillIds
                  }
                  targetSkillIds={targetSkillIds}
                  filter={filter}
                  lang={lang}
                />
              </div>
            </div>
          ) : (
            <div className="sx-empty-state">
              <h3>
                {text(
                  'Choose your direction',
                  '选择你的职业方向',
                  'Choisissez votre orientation',
                )}
              </h3>

              <p>
                {text(
                  'Select a career to explore common skill combinations and related learning opportunities.',
                  '选择一个职业，探索常见技能组合和相关学习机会。',
                  'Sélectionnez un métier pour explorer les compétences associées.',
                )}
              </p>
            </div>
          )}
        </>
      ) : (
        <div className="sx-panel-stack">

          {/* Skills-first selection */}

          <section className="sx-panel sx-discovery-controls">
            <header className="sx-panel-header">
              <div>
                <span className="sx-eyebrow">
                  {text(
                    'BUILD YOUR SKILL SET',
                    '构建你的技能组合',
                    'VOS COMPÉTENCES',
                  )}
                </span>

                <h2>
                  {text(
                    'What skills do you have?',
                    '你已经掌握哪些技能？',
                    'Quelles compétences possédez-vous ?',
                  )}
                </h2>

                <p className="sx-panel-description">
                  {text(
                    'Select skills to explore where they appear together across career directions.',
                    '选择技能，探索它们在哪些职业方向中共同出现。',
                    'Sélectionnez des compétences pour explorer les métiers associés.',
                  )}
                </p>
              </div>
            </header>

            <div className="sx-segmented-control">
              <button
                type="button"
                aria-pressed={
                  category === 'technical'
                }
                className={
                  category === 'technical'
                    ? 'is-active'
                    : ''
                }
                onClick={() =>
                  changeCategory('technical')
                }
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
                className={
                  category === 'soft'
                    ? 'is-active'
                    : ''
                }
                onClick={() =>
                  changeCategory('soft')
                }
              >
                {text(
                  'Soft skills',
                  '软技能',
                  'Compétences transversales',
                )}
              </button>
            </div>

            <div className="sx-skill-filter">
              <div className="sx-filter-heading">
                <strong>
                  {text(
                    'Select your skills',
                    '选择你的技能',
                    'Sélectionnez vos compétences',
                  )}
                </strong>

                <button
                  type="button"
                  className="sx-text-button"
                  onClick={() => {
                    updateSelectedSkills([])
                    setSearch('')
                    setShowAllSkills(false)
                  }}
                >
                  {text(
                    'Clear selection',
                    '清空选择',
                    'Effacer la sélection',
                  )}
                </button>
              </div>

              <input
                type="search"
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
            </div>

            <div
              id="sx-discovery-skill-list"
              className="sx-chip-list"
              style={{ maxHeight: 'none', overflow: 'visible' }}
            >
              {visibleSkills.map((skill) => {
                const active =
                  selectedSkills.includes(
                    skill.skill_id,
                  )

                return (
                  <button
                    key={skill.skill_id}
                    type="button"
                    aria-pressed={active}
                    className={`sx-chip ${active ? 'is-selected' : ''}`}
                    onClick={() =>
                      toggleSkill(skill.skill_id)
                    }
                  >
                    {active ? '✓ ' : '+ '}
                    {skill.label}

                    {confirmed.has(skill.skill_id) && (
                      <span
                        className="sx-confirmed-mark"
                        aria-label={text(
                          'Confirmed skill',
                          '已确认技能',
                          'Compétence confirmée',
                        )}
                      >
                        ✓
                      </span>
                    )}


                  </button>
                )
              })}
            </div>

            {!query && canExpand && (
              <button
                type="button"
                className="sx-text-button"
                aria-expanded={showAllSkills}
                aria-controls="sx-discovery-skill-list"
                onClick={() => setShowAllSkills((current) => !current)}
              >
                {showAllSkills
                  ? text(
                      'Show less',
                      '收起',
                      'Afficher moins',
                    )
                  : text(
                      'Show all skills',
                      '显示全部技能',
                      'Afficher toutes les compétences',
                    )}
              </button>
            )}

            {matchingSkills.length === 0 && (
              <p className="sx-detail-note">
                {text(
                  'No matching skills.',
                  '没有找到匹配的技能。',
                  'Aucune compétence trouvée.',
                )}
              </p>
            )}

            <div className="sx-selection-summary">
              <strong>
                {text(
                  `${selectedSkills.length} skills selected`,
                  `已选择 ${selectedSkills.length} 项技能`,
                  `${selectedSkills.length} compétences sélectionnées`,
                )}
              </strong>


            </div>
          </section>

          {/* B3 — Career discovery */}

          <CareerDiscoveryPanel
            bundle={bundle}
            category={category}
            selectedSkills={selectedSkills}
            filter={filter}
            lang={lang}
            skillName={skillName}
            roleName={roleName}
            onExploreRole={exploreRole}
          />
        </div>
      )}

      <footer className="sx-exploration-footer">
        {text(
          'Based on observed skill requirements in analyzable job postings. These relationships do not establish causation, hiring probability, or a required learning order.',
          '基于可分析招聘岗位中观察到的技能要求。技能关联不代表因果关系、录用概率或规定的学习顺序。',
          'Analyse fondée sur les compétences observées dans les offres d’emploi analysables, sans établir de causalité ni de probabilité d’embauche.',
        )}
      </footer>
    </div>
  )
}