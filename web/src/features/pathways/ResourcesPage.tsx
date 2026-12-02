import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDataVersion } from '../../data/DataVersionContext'
import { labelFor, LEVEL_LABELS, RESOURCE_TYPE_LABELS } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { FavoriteButton } from '../favorites/FavoritesContext'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'

export function ResourcesPage() {
  const { t, lang } = useLanguage()
  usePageTitle(t('nav.resources'))
  const { config } = useDataVersion()
  const { phase, reload } = useMarketBundle(config.pathwaysBundlePath)
  const [params, setParams] = useSearchParams()
  const search = params.toString()
  const [filters, setFilters] = useState(() => new URLSearchParams(search))
  const latest = useRef(filters)
  const observed = useRef(search)
  useEffect(() => {
    if (observed.current === search) return
    observed.current = search
    latest.current = new URLSearchParams(search)
    setFilters(latest.current)
  }, [search])
  const query = filters.get('q') ?? ''
  const skillId = filters.get('skill') ?? ''
  const level = filters.get('level') ?? ''
  const bundle = phase.phase === 'ok' && phase.bundle.manifest.run_status !== 'failed' ? phase.bundle : null
  const skills = bundle?.skills.filter(skill => bundle.resources.some(resource => resource.skill_ids.includes(skill.skill_id))) ?? []
  function update(key: string, value: string) {
    const next = new URLSearchParams(latest.current)
    if (value) next.set(key, value)
    else next.delete(key)
    latest.current = next
    observed.current = next.toString()
    setFilters(next)
    setParams(next, {replace: key === 'q'})
  }
  const skillNames = new Map(skills.map(skill => [skill.skill_id, skill.label]))
  const term = query.trim().toLocaleLowerCase()
  const resources = bundle?.resources.filter(resource =>
    (!level || resource.level === level) && (!skillId || resource.skill_ids.includes(skillId)) &&
    (!term || [resource.title, ...skills.filter(s => resource.skill_ids.includes(s.skill_id)).flatMap(s => [s.label, ...s.aliases])]
      .some(value => value.toLocaleLowerCase().includes(term))))


  return (
    <>
      <h1>{t('nav.resources')}</h1>
      <DatasetStatePanels phase={phase} onRetry={reload} />
      {phase.phase === 'ok' && phase.bundle.manifest.run_status === 'failed' && <p role="alert">{t('market.failedRefusal')}</p>}
      {bundle && <section className="panel resource-filters">
        <label>{t('resources.search')}<input type="search" value={query} onChange={e => update('q', e.target.value)} /></label>
        <label>{t('market.col.skill')}<select value={skillId} onChange={e => update('skill', e.target.value)}>
          <option value="">{t('resources.anySkill')}</option>{skills.map(s => <option key={s.skill_id} value={s.skill_id}>{s.label}</option>)}</select></label>
        <label>{t('field.level')}<select value={level} onChange={e => update('level', e.target.value)}>
          <option value="">{t('resources.anyLevel')}</option>{['beginner','intermediate'].map(id => <option key={id} value={id}>{labelFor(LEVEL_LABELS, id, lang)}</option>)}</select></label>
        <button type="button" onClick={() => {
          const empty = new URLSearchParams()
          latest.current = empty
          observed.current = ''
          setFilters(empty)
          setParams(empty)
        }}>{t('market.clearFilters')}</button>
      </section>}
      {resources?.length === 0 && <p role="status">{t(bundle?.resources.length ? 'resources.noMatches' : 'resources.empty')}</p>}
      {resources?.map(resource => (
        <article className="panel" key={resource.resource_id}>
          <h2>{resource.title}</h2>
          <p>{resource.skill_ids.map(id => skillNames.get(id) ?? id.replaceAll('_', ' ')).join(' · ')}</p>
          <p>
            {labelFor(RESOURCE_TYPE_LABELS, resource.resource_type, lang)} · {labelFor(LEVEL_LABELS, resource.level, lang)}
          </p>
          <p>{t(resource.eligibility_note ? 'a4.pathways.eligibilityKnown' : 'a4.pathways.eligibilityUnknown', { note: resource.eligibility_note ?? '' })}</p>
          <p className="note">{t('a4.pathways.verifiedAt')} <code>{resource.verified_at}</code></p>
          <p className="account-actions">
            <a href={resource.source_url} target="_blank" rel="noreferrer">{t('field.sourceUrl')}</a>
            <FavoriteButton type="resource" id={resource.resource_id} />
          </p>
        </article>
      ))}
    </>
  )
}
