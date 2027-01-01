import { useResultMotion } from '../../components/useResultMotion'
import { useEffect, useState } from 'react'
import { useDataVersion } from '../../data/DataVersionContext'
import { displayDate } from '../../i18n/displayDate'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { CatalogPager, useCatalogPagination } from '../catalog/CatalogNavigation'
import { useCatalogParams } from '../catalog/useCatalogParams'
import { useFavorites } from '../favorites/FavoritesContext'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import { OpportunityCard } from './OpportunityCard'
import { organizerSearchName } from './opportunityCopy'
import { OpportunityFilters, opportunityCategoryOptions } from './OpportunityFilters'
import {
  filterOpportunities,
  groupSessions,
  opportunityFacets,
  readOpportunityFilter,
  writeOpportunityFilter,
  type OpportunityFilter,
} from './criteria'

export function OpportunitiesPage() {
  const { lang, t } = useLanguage()
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const title = text('Opportunities', '活动与实践机会', 'Activités et occasions')
  usePageTitle(title)

  const { config } = useDataVersion()
  const favorites = useFavorites()
  const savingUnavailable = favorites ? !favorites.configured : config.mode !== 'demo'
  const catalog = useMarketBundle(config.opportunitiesBundlePath ?? config.pathwaysBundlePath)
  const { params, update: updateParams } = useCatalogParams()
  const filter = readOpportunityFilter(params)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(interval)
  }, [])

  const bundle = catalog.phase.phase === 'ok' ? catalog.phase.bundle : null
  const skillNames = new Map(bundle?.skills.map(skill => [skill.skill_id, skill.label]))
  const organizers = new Map(bundle?.organizers?.map(organizer => [organizer.organizer_id, organizer]))
  const organizerNames = new Map([...organizers].map(([id, organizer]) => [id, organizerSearchName(id, organizer.name)]))
  const isPackaged = config.mode === 'integration'
  const records = bundle?.opportunities ?? []
  const groups = groupSessions(filterOpportunities(records, filter, now, organizerNames))
  const paging = useCatalogPagination(params, updateParams, groups.length, 6)
  const results = useResultMotion<HTMLDivElement>(groups.length ? params.toString() : null)
  const missingFromPartialPackage = isPackaged && bundle?.manifest.run_status === 'partial' && records.length === 0

  function update(next: Partial<OpportunityFilter>, replace = false) {
    if (replace && next.types) paging.focusAfterChange()
    updateParams(current => writeOpportunityFilter({ ...readOpportunityFilter(current), ...next }), replace)
  }

  const facetsFor = (draft: OpportunityFilter) => opportunityFacets(records, draft, now, organizerNames)
  const count = (draft: OpportunityFilter) => groupSessions(filterOpportunities(records, draft, now, organizerNames)).length
  const categories = {
    ...opportunityCategoryOptions(filter, facetsFor(filter), lang, update),
    resultCount: (types: string[]) => count({ ...filter, types }),
  }

  return (
    <>
      <h1 className="wide-page-title">{title}</h1>
      <DatasetStatePanels phase={catalog.phase} onRetry={catalog.reload} loadingMotion />
      <p className="lead">{t('opportunities.intro')}</p>
      {bundle?.manifest.run_status === 'failed' ? (
        <p role="alert">{text('This dataset failed validation for use.', '该数据批次不可使用。', 'Ce lot a échoué à la validation.')}</p>
      ) : bundle && (
        <>
          <p className="note">{text('Updated', '更新时间', 'Mise à jour')} · {displayDate(bundle.manifest.generated_at, lang)}</p>
          {records.length > 0 && (
            <OpportunityFilters filter={filter} isPackaged={isPackaged} update={update}
              categories={categories} facetsFor={facetsFor} count={count} />
          )}
          {missingFromPartialPackage ? (
            <p className="empty-state" role="status">{text(
              'This partial D7 package contains no opportunity records. Check again after the opportunity data arrives.',
              '此 D7 部分包未包含活动与实践机会记录。请在机会数据交接后查看。',
              'Ce lot D7 partiel ne contient pas encore de données sur les activités.',
            )}</p>
          ) : records.length === 0 ? (
            <p className="empty-state" role="status">{text(
              'This snapshot contains no verified opportunities.',
              '本次快照没有已核验的活动与实践机会。',
              'Aucune activité vérifiée dans cette version.',
            )}</p>
          ) : groups.length === 0 ? (
            <p className="empty-state" role="status">{text(
              'No matching opportunities. Try clearing the filters or viewing all opportunities.',
              '暂无匹配机会。可清空筛选，或切换为全部机会。',
              'Aucune activité correspondante. Effacez les filtres ou affichez toutes les activités.',
            )}</p>
          ) : (
            <>
              <CatalogPager paging={paging} options={categories} />
              {savingUnavailable && <p className="note opportunity-save-note">{t('fav.preview')}</p>}
              <div ref={results} className="catalog-list">
                {groups.slice(paging.start, paging.end).map(sessions => (
                  <OpportunityCard key={sessions[0].opportunity_id} sessions={sessions} now={now} organizers={organizers}
                    skillNames={skillNames} showFavorite={!savingUnavailable} />
                ))}
              </div>
              <CatalogPager paging={paging} options={categories} bottom />
            </>
          )}
        </>
      )}
    </>
  )
}
