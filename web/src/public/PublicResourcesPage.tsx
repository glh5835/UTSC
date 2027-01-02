import { useResultMotion } from '../components/useResultMotion'
import { displayDate } from '../i18n/displayDate'
import { marketDay, recentMarketRange } from '../features/market/marketHistory'
import { FavoriteButton } from '../features/favorites/FavoritesContext'
import { useMemo, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { usePageTitle } from '../usePageTitle'
import { useDataVersion } from '../data/DataVersionContext'
import { labelFor, LEVEL_LABELS, RESOURCE_TYPE_LABELS } from '../data/labels'
import { PathwayRole, PathwaySkills } from '../features/pathways/PathwayChoices'
import type { CanonicalRoleId } from '../features/market/criteria'
import { DatasetStatePanels, useMarketBundle } from '../features/market/useMarketBundle'
import { recommendResources, roleSkillOverview, type BeginnerFit } from '../lib/recommend'
import type { Resource } from '../data/types'
import type { TxKey } from '../i18n/en'

const FIT_LABELS: Record<BeginnerFit, TxKey> = {
  beginner_friendly: 'a4.pathways.fit.beginner_friendly',
  unknown: 'a4.pathways.fit.unknown',
  prerequisites_required: 'a4.pathways.fit.prerequisites_required',
}

/** Reuse accepted recommendation/statistics functions, without Auth or personal gateways. */
export function PublicResourcesPage() {
  const { t } = useLanguage()
  usePageTitle(t('nav.pathways'))
  const { config } = useDataVersion()
  const catalog = useMarketBundle(config.pathwaysBundlePath)
  const [roleId, setRoleId] = useState<CanonicalRoleId | null>(null)
  const [targets, setTargets] = useState<string[]>([])
  const results = useResultMotion<HTMLOListElement>(targets)
  const bundle = catalog.phase.phase === 'ok' ? catalog.phase.bundle : null
  const overview = useMemo(() => bundle && roleId ? roleSkillOverview(bundle, roleId, recentMarketRange(marketDay(bundle, config.mode !== 'published'))) : null, [bundle, roleId, config.mode])
  const recommendations = useMemo(() => bundle ? recommendResources(bundle, targets) : null, [bundle, targets])
  const nameOf = (id: string) => bundle?.skills.find(skill => skill.skill_id === id)?.label ?? t('a3.profile.unknownSkill')
  function toggleTarget(id: string) {
    setTargets(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])
  }
  return (
    <>
      <h1>{t('nav.pathways')}</h1>
      <p className="lead">{t('public.resources.intro')}</p>
      {config.mode === 'demo' ? <p className="banner banner-warn" role="note">{t('a4.pathways.demoNote')}</p> : null}
      <DatasetStatePanels phase={catalog.phase} onRetry={catalog.reload} />
      <section className="panel" aria-labelledby="public-role-heading">
        <h2 id="public-role-heading">{t('a4.pathways.roleHeading')}</h2>
        <p className="note">{t('a4.pathways.roleNote')}</p>
        <PathwayRole role={roleId} onChange={setRoleId} />
        {roleId === null ? <p className="note">{t('a4.pathways.noRole')}</p> : null}
      </section>
      {overview ? (
        <section className="panel" aria-labelledby="public-target-heading">
          <h2 id="public-target-heading">{t('a4.pathways.skillsHeading')}</h2>
          <p className="note">{t('a4.pathways.skillsNote')}</p>
          <dl className="def-list">
            <div className="def-row"><dt>{t('a4.pathways.statSample')}</dt><dd><strong>{overview.f}</strong></dd></div>
            <div className="def-row"><dt>{t('a4.pathways.statAnalyzable')}</dt><dd><strong>{overview.d}</strong></dd></div>
          </dl>
          {overview.f === 0 ? (
            <p className="empty-state" role="status">{t('market.noRoleRecords')}</p>
          ) : !overview.rows.some(({ stat }) => stat.n > 0) ? <p className="empty-state">{t(overview.d ? 'market.noneMentioned' : 'market.noAnalyzableData')}</p> : (
            <PathwaySkills overview={overview} targets={targets} toggle={toggleTarget} />
          )}
          <p className="note">{t('public.resources.targetNote')}</p>
          {targets.length > 0 ? <p role="status">{t('a4.pathways.targetsSelected', { count: targets.length, skills: targets.map(nameOf).join(', ') })}</p> : null}
        </section>
      ) : null}
      <section className="panel" aria-labelledby="public-recs-heading">
        <h2 id="public-recs-heading">{t('a4.pathways.recommendationsHeading')}</h2>
        <p className="note">{t('a4.pathways.recommendationsNote')}</p>
        {targets.length === 0 ? <p role="status">{t('a4.pathways.noTargets')}</p> : (
          <>
            {recommendations?.recommendations.length === 0 ? <p className="empty-state" role="status">{t('a4.pathways.noMatches')}</p> : null}
            <ol ref={results} className="reason-list">
              {recommendations?.recommendations.map(entry => (
                <li key={entry.resource.resource_id} className="a4-recommendation">
                  <ResourceCard resource={entry.resource} matchedSkillLabels={entry.matchedTargetSkillIds.map(nameOf)} fit={entry.beginnerFit} />
                </li>
              ))}
            </ol>
            {recommendations && recommendations.unmatchedTargetSkillIds.length > 0 ? (
              <p className="note">{t('a4.pathways.unmatchedTargets', { skills: recommendations.unmatchedTargetSkillIds.map(nameOf).join(', ') })}</p>
            ) : null}
            <p className="note">{t('a4.pathways.fitBasisNote')}</p>
            <p className="note">{t('a4.pathways.noProbabilityNote')}</p>
          </>
        )}
      </section>
    </>
  )
}

function ResourceCard({ resource, matchedSkillLabels, fit }: { resource: Resource; matchedSkillLabels: string[]; fit: BeginnerFit }) {
  const { t, lang } = useLanguage()
  return (
    <article className="a4-resource">
      <p><strong>{resource.title}</strong> <FavoriteButton type="resource" id={resource.resource_id} />{' '}
        <span className="chip">{labelFor(RESOURCE_TYPE_LABELS, resource.resource_type, lang)}</span>{' '}
        <span className="chip chip-muted">{t('field.level')}: {labelFor(LEVEL_LABELS, resource.level, lang)}</span>
      </p>
      <p>{t('a4.pathways.reasonMatches', { count: matchedSkillLabels.length, skills: matchedSkillLabels.join(', ') })}</p>
      <p>{t('field.level')} → {t(FIT_LABELS[fit])}</p>
      <p className="banner banner-warn">{t(resource.eligibility_note === null ? 'a4.pathways.eligibilityUnknown' : 'a4.pathways.eligibilityKnown', { note: resource.eligibility_note ?? '' })}</p>
      <p className="note">{t('a4.pathways.verifiedAt')} {displayDate(resource.verified_at, lang)} ·{' '}
        <a href={resource.source_url} target="_blank" rel="noreferrer">{t('field.sourceUrl')}</a>
      </p>
    </article>
  )
}
