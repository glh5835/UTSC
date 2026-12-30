import { useResultMotion } from '../../components/useResultMotion'
import { ReadMore } from '../../components/Surface'
import { useCompact } from '../../components/Pocket'
import { CatalogCategories, CatalogPager, useCatalogPagination, type CategoryOptions } from '../catalog/CatalogNavigation'
import { FilterSheet } from '../catalog/FilterSheet'
import { displayDate } from '../../i18n/displayDate'
import { useDataVersion } from '../../data/DataVersionContext'
import { labelFor, LEVEL_LABELS, RESOURCE_TYPE_LABELS } from '../../data/labels'
import type { Resource } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { FavoriteButton, useFavorites } from '../favorites/FavoritesContext'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import { useCatalogParams } from '../catalog/useCatalogParams'
import './resourcesPage.css'

const categoryLabels = {
  course: { zh: '课程学习', en: 'Courses', fr: 'Cours' },
  tutorial: { zh: '实操教程', en: 'Hands-on tutorials', fr: 'Tutoriels pratiques' },
  documentation: { zh: '参考文档', en: 'Reference documentation', fr: 'Documentation de référence' },
  other: { zh: '其他资源', en: 'Other resources', fr: 'Autres ressources' },
}
const categoryOrder = Object.keys(categoryLabels) as Resource['resource_type'][]
const copy = {
  zh: { categories: '资源分类', all: '全部资源', details: '详情' },
  en: { categories: 'Resource categories', all: 'All resources', details: 'Details' },
  fr: { categories: 'Catégories de ressources', all: 'Toutes les ressources', details: 'Détails' },
}

export function ResourcesPage() {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  usePageTitle(t('nav.resources'))
  const { config } = useDataVersion()
  const favorites = useFavorites()
  const savingUnavailable = favorites ? !favorites.configured : config.mode !== 'demo'
  const { phase, reload } = useMarketBundle(config.pathwaysBundlePath)
  const { params: filters, update: updateParams } = useCatalogParams()
  const query = filters.get('q') ?? ''
  const skillId = filters.get('skill') ?? ''
  const level = filters.get('level') ?? ''
  const type = filters.get('type') ?? ''
  const bundle = phase.phase === 'ok' && phase.bundle.manifest.run_status !== 'failed' ? phase.bundle : null
  const skills = bundle?.skills.filter(skill => bundle.resources.some(resource => resource.skill_ids.includes(skill.skill_id))) ?? []
  const skillById = new Map(skills.map(skill => [skill.skill_id, skill]))
  const term = query.trim().toLocaleLowerCase()
  const selected = { skill: skillId, level }
  const searched = bundle?.resources.filter(resource => {
    if (!term || resource.title.toLocaleLowerCase().includes(term)) return true
    return resource.skill_ids.some(id => {
      const skill = skillById.get(id)
      return skill && [skill.label, ...skill.aliases].some(value => value.toLocaleLowerCase().includes(term))
    })
  })
  function matches({ skill, level }: typeof selected) {
    return searched?.filter(resource => (!level || resource.level === level) && (!skill || resource.skill_ids.includes(skill)))
  }
  function inCategory(resource: Resource) {
    return !type || resource.resource_type === type
  }
  const available = matches(selected)
  const resources = available?.filter(inCategory)
  const paging = useCatalogPagination(filters, updateParams, resources?.length ?? 0, 12)
  const results = useResultMotion<HTMLDivElement>(resources?.length ? filters.toString() : null)
  const summary = [
    skillId && (skillById.get(skillId)?.label ?? t('a3.profile.unknownSkill')),
    level && labelFor(LEVEL_LABELS, level, lang),
  ].filter(Boolean)
  const localized = copy[lang]

  const resourceTypes = new Set<string>(bundle?.resources.map(resource => resource.resource_type))
  if (type) resourceTypes.add(type)
  const categoryCounts = new Map<string, number>()
  for (const resource of available ?? []) {
    categoryCounts.set(resource.resource_type, (categoryCounts.get(resource.resource_type) ?? 0) + 1)
  }
  const categories: CategoryOptions = {
    title: localized.categories,
    allLabel: localized.all,
    allCount: available?.length ?? 0,
    items: [...new Set([...categoryOrder, ...resourceTypes])].filter(id => resourceTypes.has(id)).map(id => ({
      value: id,
      label: labelFor(Object.hasOwn(categoryLabels, id) ? categoryLabels : RESOURCE_TYPE_LABELS, id, lang) || id,
      count: categoryCounts.get(id) ?? 0,
    })),
    selected: type ? [type] : [],
    onChange: (values, replace) => {
      if (replace) paging.focusAfterChange()
      apply({ type: values[0] ?? '' }, replace)
    },
  }

  function choices(value: typeof selected, change: (patch: Partial<typeof selected>) => void) {
    return <>
      <label className="cf-select"><span>{t('market.col.skill')}</span>
        <select value={value.skill} onChange={e => change({ skill: e.target.value })}>
          <option value="">{t('resources.anySkill')}</option>
          {skills.map(s => <option key={s.skill_id} value={s.skill_id}>{s.label}</option>)}
        </select>
      </label>
      <label className="cf-select"><span>{t('field.level')}</span>
        <select value={value.level} onChange={e => change({ level: e.target.value })}>
          <option value="">{t('resources.anyLevel')}</option>
          {['beginner','intermediate'].map(id => <option key={id} value={id}>{labelFor(LEVEL_LABELS, id, lang)}</option>)}
        </select>
      </label>
    </>
  }
  function apply(patch: Partial<typeof selected & { q: string; type: string }>, replace = false) {
    updateParams(next => {
      let changed = false
      for (const [key, value] of Object.entries(patch)) {
        if ((next.get(key) ?? '') === value) continue
        changed = true
        if (value) next.set(key, value)
        else next.delete(key)
      }
      if (changed) next.delete('page')
    }, replace)
  }

  return (
    <>
      <h1 className="wide-page-title">{t('nav.resources')}</h1>
      <DatasetStatePanels phase={phase} onRetry={reload} loadingMotion />
      <p className="lead">{t('resources.intro')}</p>
      {phase.phase === 'ok' && phase.bundle.manifest.run_status === 'failed' && <p role="alert">{t('market.failedRefusal')}</p>}
      {bundle && bundle.resources.length > 0 && <section className="panel catalog-filters resource-catalog-filters" aria-label={t('nav.resources')}>
        <CatalogCategories options={categories} />
        <div className="catalog-filter-row resource-toolbar">
          <FilterSheet title={t('market.filterHeading')} value={selected} reset={{ skill: '', level: '' }}
            summary={summary} count={draft => matches(draft)?.filter(inCategory).length ?? 0} onApply={draft => apply(draft, true)}>
            {choices}
          </FilterSheet>
          <label className="catalog-search">{t('resources.search')}<input type="search" value={query} onChange={e => apply({ q: e.target.value }, true)} /></label>
          {!compact && <>
            {choices(selected, apply)}
            <button type="button" disabled={!query && !skillId && !level && !type}
              onClick={() => apply({ q: '', skill: '', level: '', type: '' })}>{t('market.clearFilters')}</button>
          </>}
        </div>
      </section>}
      {resources?.length === 0 && <p className="empty-state" role="status">
        {t(bundle?.resources.length ? 'resources.noMatches' : 'resources.empty')}
      </p>}
      {resources && resources.length > 0 && <>
        <CatalogPager paging={paging} options={categories} />
        {savingUnavailable && <p className="note resource-save-note">{t('fav.preview')}</p>}
        <div ref={results} className="catalog-list">{resources.slice(paging.start, paging.end).map(resource => (
          <article className="panel catalog-card resource-card" key={resource.resource_id}>
            <h2>{resource.title}</h2>
            <ul className="chip-list">
              <li className="chip">{labelFor(RESOURCE_TYPE_LABELS, resource.resource_type, lang)}</li>
              <li className="chip chip-muted">{labelFor(LEVEL_LABELS, resource.level, lang)}</li>
              {resource.skill_ids.map(id => <li className="chip chip-muted" key={id}>{skillById.get(id)?.label ?? t('a3.profile.unknownSkill')}</li>)}
            </ul>
            <div className="account-actions resource-card-actions">
              <ReadMore label={localized.details} title={resource.title}>
                <p>{labelFor(RESOURCE_TYPE_LABELS, resource.resource_type, lang)} · {labelFor(LEVEL_LABELS, resource.level, lang)}</p>
                <p>{t(resource.eligibility_note ? 'a4.pathways.eligibilityKnown' : 'a4.pathways.eligibilityUnknown', { note: resource.eligibility_note ?? '' })}</p>
                <p className="note">{t('a4.pathways.verifiedAt')} <time dateTime={resource.verified_at}>{displayDate(resource.verified_at, lang)}</time></p>
                <div className="cf-links"><a href={resource.source_url} target="_blank" rel="noreferrer">{t('field.sourceUrl')}</a></div>
              </ReadMore>
              <a href={resource.source_url} target="_blank" rel="noreferrer">{t('field.sourceUrl')}</a>
              {!savingUnavailable && <FavoriteButton type="resource" id={resource.resource_id} />}
            </div>
          </article>
        ))}</div>
        <CatalogPager paging={paging} options={categories} bottom />
      </>}
    </>
  )
}
