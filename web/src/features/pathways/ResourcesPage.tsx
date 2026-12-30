import { useResultMotion } from '../../components/useResultMotion'
import { ReadMore } from '../../components/Surface'
import { useCompact } from '../../components/Pocket'
import { FilterSheet } from '../catalog/FilterSheet'
import { displayDate } from '../../i18n/displayDate'
import { useDataVersion } from '../../data/DataVersionContext'
import { labelFor, LEVEL_LABELS, RESOURCE_TYPE_LABELS } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { FavoriteButton } from '../favorites/FavoritesContext'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import { useCatalogParams } from '../catalog/useCatalogParams'

export function ResourcesPage() {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  usePageTitle(t('nav.resources'))
  const { config } = useDataVersion()
  const { phase, reload } = useMarketBundle(config.pathwaysBundlePath)
  const { params: filters, update: updateParams } = useCatalogParams()
  const query = filters.get('q') ?? ''
  const skillId = filters.get('skill') ?? ''
  const level = filters.get('level') ?? ''
  const type = filters.get('type') ?? ''
  const bundle = phase.phase === 'ok' && phase.bundle.manifest.run_status !== 'failed' ? phase.bundle : null
  const skills = bundle?.skills.filter(skill => bundle.resources.some(resource => resource.skill_ids.includes(skill.skill_id))) ?? []
  function update(key: string, value: string) {
    updateParams(next => {
      if (value) next.set(key, value)
      else next.delete(key)
    }, key === 'q')
  }
  const skillNames = new Map(skills.map(skill => [skill.skill_id, skill.label]))
  const resourceTypes = [...new Set(bundle?.resources.map(resource => resource.resource_type))]
  const term = query.trim().toLocaleLowerCase()
  const selected = { skill: skillId, type, level }
  function matches({ skill, type, level }: typeof selected) {
    return bundle?.resources.filter(resource =>
      (!level || resource.level === level) && (!skill || resource.skill_ids.includes(skill)) && (!type || resource.resource_type === type) &&
      (!term || [resource.title, ...skills.filter(s => resource.skill_ids.includes(s.skill_id)).flatMap(s => [s.label, ...s.aliases])]
        .some(value => value.toLocaleLowerCase().includes(term))))
  }
  const resources = matches(selected)
  const results = useResultMotion<HTMLDivElement>(resources?.length ? filters.toString() : null)
  const summary = [
    skillId && (skillNames.get(skillId) ?? t('a3.profile.unknownSkill')),
    level && labelFor(LEVEL_LABELS, level, lang),
    type && labelFor(RESOURCE_TYPE_LABELS, type, lang),
  ].filter(Boolean)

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
      <label className="cf-select"><span>{t('field.resourceType')}</span>
        <select value={value.type} onChange={e => change({ type: e.target.value })}>
          <option value="">{t('catalog.anyType')}</option>
          {resourceTypes.map(id => <option key={id} value={id}>{labelFor(RESOURCE_TYPE_LABELS, id, lang)}</option>)}
        </select>
      </label>
    </>
  }
  function apply(patch: Partial<typeof selected>, replace = false) {
    updateParams(next => {
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
    }, replace)
  }

  return (
    <>
      <h1>{t('nav.resources')}</h1>
      <DatasetStatePanels phase={phase} onRetry={reload} loadingMotion />
      <p className="lead">{t('resources.intro')}</p>
      {phase.phase === 'ok' && phase.bundle.manifest.run_status === 'failed' && <p role="alert">{t('market.failedRefusal')}</p>}
      {bundle && bundle.resources.length > 0 && <section className="panel catalog-filters" aria-label={t('nav.resources')}>
        <div className="catalog-filter-row resource-toolbar">
          <label className="catalog-search">{t('resources.search')}<input type="search" value={query} onChange={e => update('q', e.target.value)} /></label>
          <FilterSheet title={t('market.filterHeading')} value={selected} reset={{ skill: '', type: '', level: '' }}
            summary={summary} count={draft => matches(draft)?.length ?? 0} onApply={draft => apply(draft, true)}>
            {choices}
          </FilterSheet>
          {!compact && <>
            {choices(selected, apply)}
            <button type="button" disabled={!query && !skillId && !level && !type} onClick={() => updateParams(next => {
              for (const key of ['q', 'skill', 'level', 'type']) next.delete(key)
            })}>{t('market.clearFilters')}</button>
          </>}
        </div>
      </section>}
      {resources && <p className={resources.length ? 'catalog-count' : 'empty-state'} role="status">
        {resources.length ? t('catalog.results', { count: resources.length }) : t(bundle?.resources.length ? 'resources.noMatches' : 'resources.empty')}
      </p>}
      {resources && resources.length > 0 && <div ref={results} className="catalog-list">{resources.map(resource => (
        <article className="panel catalog-card" key={resource.resource_id}>
          <div className="chip-list">
            <span className="chip">{labelFor(RESOURCE_TYPE_LABELS, resource.resource_type, lang)}</span>
            <span className="chip chip-muted">{labelFor(LEVEL_LABELS, resource.level, lang)}</span>
          </div>
          <h2>{resource.title}</h2>
          {resource.skill_ids.length > 0 && <ul className="chip-list">
            {resource.skill_ids.map(id => <li className="chip chip-muted" key={id}>{skillNames.get(id) ?? t('a3.profile.unknownSkill')}</li>)}
          </ul>}
          <ReadMore label={t('catalog.resourceSources')} title={resource.title}>
            <p>{labelFor(RESOURCE_TYPE_LABELS, resource.resource_type, lang)} · {labelFor(LEVEL_LABELS, resource.level, lang)}</p>
            <p>{t(resource.eligibility_note ? 'a4.pathways.eligibilityKnown' : 'a4.pathways.eligibilityUnknown', { note: resource.eligibility_note ?? '' })}</p>
            <p className="note">{t('a4.pathways.verifiedAt')} <time dateTime={resource.verified_at}>{displayDate(resource.verified_at, lang)}</time></p>
            <div className="cf-links"><a href={resource.source_url} target="_blank" rel="noreferrer">{t('field.sourceUrl')}</a></div>
          </ReadMore>
          <p className="account-actions">
            <a href={resource.source_url} target="_blank" rel="noreferrer">{t('field.sourceUrl')}</a>
            <FavoriteButton type="resource" id={resource.resource_id} />
          </p>
        </article>
      ))}</div>}
    </>
  )
}
