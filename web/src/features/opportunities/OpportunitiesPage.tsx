import { useEffect, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { useDataVersion } from '../../data/DataVersionContext'
import { ACTIVITY_TYPE_LABELS, TOPIC_LABELS, OPPORTUNITY_KIND_LABELS, BEGINNER_LEVEL_LABELS, FORMAT_LABELS, labelFor, type BilingualLabel } from '../../data/labels'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import { useCatalogParams } from '../catalog/useCatalogParams'
import { FavoriteButton } from '../favorites/FavoritesContext'
import { calendarIssue, downloadCalendar, safeExternalUrl } from '../../lib/calendar'
import { EMPTY_OPPORTUNITY_FILTER, filterOpportunities, opportunityState, readOpportunityFilter, writeOpportunityFilter, type OpportunityFilter } from './criteria'

export function OpportunitiesPage() {
  const { lang } = useLanguage(), text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  usePageTitle(text('Opportunities', '活动与实践机会', "Activités et occasions"))
  const { config } = useDataVersion(), catalog = useMarketBundle(config.opportunitiesBundlePath ?? config.pathwaysBundlePath)
  const { params, update: updateParams } = useCatalogParams()
  const filter = readOpportunityFilter(params)
  const [from, setFrom] = useState(filter.from), [to, setTo] = useState(filter.to), [error, setError] = useState('')
  const [invalidDates, setInvalidDates] = useState(false)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(id) }, [])
  useEffect(() => { setFrom(filter.from); setTo(filter.to); setInvalidDates(false) }, [filter.from, filter.to])
  const bundle = catalog.phase.phase === 'ok' ? catalog.phase.bundle : null
  const organizers = new Map(bundle?.organizers?.map(organizer => [organizer.organizer_id, organizer]))
  const organizerNames = new Map([...organizers].map(([id, organizer]) => [id, organizer.name]))
  const items = bundle ? filterOpportunities(bundle.opportunities, filter, now, organizerNames) : []
  const advancedCount = [filter.kind, filter.types, filter.topics, filter.skills, filter.levels, filter.formats]
    .reduce((count, values) => count + values.length, Number(Boolean(filter.from || filter.to)))
  const missingFromPartialPackage = config.mode === 'integration' &&
    bundle?.manifest.run_status === 'partial' && bundle.opportunities.length === 0
  const update = (next: Partial<OpportunityFilter>, replace = false) => {
    updateParams(current => writeOpportunityFilter({ ...readOpportunityFilter(current), ...next }), replace)
  }
  function clearFilters() {
    setError('')
    setInvalidDates(false)
    setFrom('')
    setTo('')
    update(EMPTY_OPPORTUNITY_FILTER)
  }
  function choices(key: 'kind' | 'types' | 'topics' | 'skills' | 'levels' | 'formats', title: string, labels: Record<string, BilingualLabel>) {
    return <details className="op-filter"><summary>{title} ({filter[key].length})</summary><fieldset><legend>{title}</legend>
      {Object.keys(labels).map((value) => <label className="market-option" key={value}>
        <input type="checkbox" value={value} checked={filter[key].includes(value)} onChange={() => update({ [key]: filter[key].includes(value) ? filter[key].filter(x => x !== value) : [...filter[key], value] })} />
        {labelFor(labels, value, lang)}
      </label>)}
    </fieldset></details>
  }
  const statusLabels = {
    open: text('Open / check eligibility', '开放中／请核对资格', "Ouvert · vérifier les conditions"), registration_closed: text('Registration closed', '报名已截止', "Inscriptions closes"),
    ended: text('Ended', '活动已结束', "Terminé"), needs_review: text('Needs reconfirmation', '待重新核实', "À reconfirmer"), date_unknown: text('Time to be confirmed', '时间待确认', "Horaire à confirmer"),
  }
  return <>
    <h1>{text('Opportunities', '活动与实践机会', "Activités et occasions")}</h1>
    <DatasetStatePanels phase={catalog.phase} onRetry={catalog.reload} />
    {bundle?.manifest.run_status === 'failed' ? <p role="alert">{text('This dataset failed validation for use.', '该数据批次不可使用。', "Ce lot a échoué à la validation.")}</p> : bundle && <>
      <p className="note">{text('Snapshot', '数据版本', "Version des données")}: {bundle.manifest.dataset_version} · {bundle.manifest.generated_at}</p>
      {bundle.opportunities.length > 0 && <section className="panel catalog-filters" aria-label={text('Opportunity filters', '机会筛选', "Filtres des activités")}>
        <div className="catalog-filter-row">
          <label className="catalog-search">{text('Search title, description or organizer', '搜索标题、说明或组织', "Rechercher un titre, une description ou un organisme")}<input type="search" value={filter.q} onChange={e => update({ q: e.target.value }, true)} /></label>
          <label>{text('Show', '显示范围', "Afficher")} <select aria-label={text('Show', '显示范围', "Afficher")} value={filter.view} onChange={e => update({ view: e.target.value as OpportunityFilter['view'] })}>
            <option value="current">{text('Current', '当前机会', "En cours")}</option><option value="history">{text('History', '历史活动', "Archives")}</option>
            <option value="all">{config.mode === 'integration' ? text('All packaged records', '包内全部记录', "Tous les enregistrements") : text('All approved', '全部已批准记录', "Tous les éléments approuvés")}</option>
          </select></label>
          <button type="button" onClick={clearFilters}>{text('Clear filters', '清空筛选', "Effacer les filtres")}</button>
        </div>
        <details className="catalog-details opportunity-advanced">
          <summary>{text('More filters', '更多筛选', "Plus de filtres")}{advancedCount > 0 && ` (${advancedCount})`}</summary>
          <div className="op-filter-grid">
            {choices('kind', text('Kind', '类别', "Catégorie"), OPPORTUNITY_KIND_LABELS)}
            {choices('types', text('Activity type', '活动类型', "Type d’activité"), ACTIVITY_TYPE_LABELS)}
            {choices('topics', text('Topic', '主题', "Thème"), TOPIC_LABELS)}
            {choices('skills', text('Skills', '能力', "Compétences"), Object.fromEntries(bundle.skills.map(s => [s.skill_id, { en: s.label, zh: s.label }])))}
            {choices('levels', text('Entry requirements', '入门门槛', "Conditions de participation"), BEGINNER_LEVEL_LABELS)}
            {choices('formats', text('Format', '参与方式', "Format"), FORMAT_LABELS)}
          </div>
          <div className="op-dates"><label>{text('Starts on or after', '开始日期自', "À partir du")}<input type="date" value={from}
            aria-invalid={invalidDates} aria-describedby={invalidDates ? 'op-date-error' : undefined}
            onChange={e => { setFrom(e.target.value); setInvalidDates(false) }} /></label>
            <label>{text('Starts on or before', '开始日期至', "Jusqu’au")}<input type="date" value={to}
              aria-invalid={invalidDates} aria-describedby={invalidDates ? 'op-date-error' : undefined}
              onChange={e => { setTo(e.target.value); setInvalidDates(false) }} /></label>
            <button type="button" onClick={() => {
              if (from && to && from > to) { setInvalidDates(true); return }
              setInvalidDates(false)
              update({ from, to })
            }}>{text('Apply dates', '应用日期', "Appliquer les dates")}</button>
          </div>
          {invalidDates && <p id="op-date-error" className="banner banner-warn" role="alert">{text('Start date must not follow end date.', '起始日期不能晚于结束日期。', "La date de début doit précéder ou égaler la date de fin.")}</p>}
        </details>
      </section>}
      {error && <p role="alert" className="banner banner-warn">{error}</p>}
      {missingFromPartialPackage ? (
        <p className="empty-state" role="status">{text(
          'This partial D7 package contains no opportunity records. Check again after the opportunity data arrives.',
          '此 D7 部分包未包含活动与实践机会记录。请在机会数据交接后查看。', "Ce lot D7 partiel ne contient pas encore de données sur les activités.",
        )}</p>
      ) : bundle.opportunities.length === 0 ? (
        <p className="empty-state" role="status">{text('This snapshot contains no verified opportunities.', '本次快照没有已核验的活动与实践机会。', "Aucune activité vérifiée dans cette version.")}</p>
      ) : (
        <>
          {items.length > 0
            ? <p className="catalog-count" role="status">{text('Results', '搜索结果', 'Résultats')} ({items.length})</p>
            : <p className="empty-state" role="status">{text('No matching opportunities. Try clearing the filters or viewing all opportunities.', '暂无匹配机会。可清空筛选，或切换为全部机会。', "Aucune activité correspondante. Effacez les filtres ou affichez toutes les activités.")}</p>}
        </>
      )}
      <div className="catalog-list">{items.map(item => {
        const state = opportunityState(item, now), issue = calendarIssue(item, now)
        const organizer = organizers.get(item.organizer_id)
        const organizerUrl = safeExternalUrl(organizer?.profile_url ?? null)
        const review = config.opportunityReviews?.[item.opportunity_id]
        const reviewLabel = review === 'auto_candidate' ? text('Automatic candidate', '自动候选', "Candidature automatique")
          : review === 'human_approved' ? text('Human approved', '人工批准', "Validation humaine")
            : text('Unknown', '未知', "Inconnu")
        const source = safeExternalUrl(item.source_url), registration = safeExternalUrl(item.registration_url)
        const date = (field: 'start' | 'end' | 'deadline') => {
          const precision = item[`${field}_precision`]
          const timestamp = item[`${field}_at`]
          if (precision === 'datetime' && timestamp && Number.isFinite(Date.parse(timestamp))) {
            try {
              return new Intl.DateTimeFormat(text('en-CA', 'zh-CN', "fr-CA"), {
                dateStyle: 'medium', timeStyle: 'short', timeZone: item.timezone ?? 'UTC',
              }).format(new Date(timestamp))
            } catch {
              return timestamp
            }
          }
          return (precision === 'date' && item[`${field}_date`]) || text('Not stated', '未说明', "Non précisé")
        }
        return <article className="panel catalog-card opportunity-card" key={item.opportunity_id}>
          <div className="chip-list"><span className="chip">{labelFor(OPPORTUNITY_KIND_LABELS, item.kind, lang)}</span> <span className="chip chip-muted">{statusLabels[state]}</span></div>
          <h2>{item.title}</h2>
          <p>{item.description}</p>
          <p>{text('Organizer', '组织', "Organisme")}: {organizerUrl
            ? <a href={organizerUrl} target="_blank" rel="noreferrer">{organizer?.name}</a>
            : organizer?.name ?? item.organizer_id}</p>
          <p>{text('Start / end', '开始／结束', "Début / fin")}: {date('start')} / {date('end')}</p>
          <p>{text('Registration deadline', '报名截止', "Date limite d’inscription")}: {date('deadline')}</p>
          <p>{text('Location', '地点', "Lieu")}: {item.location ?? text('Not stated', '未说明', "Non précisé")} · {labelFor(FORMAT_LABELS, item.format, lang)}</p>
          <p>{labelFor(BEGINNER_LEVEL_LABELS, item.beginner_level, lang)} · {item.eligibility_note ?? text('Eligibility not stated; confirm with the organizer.', '资格未说明，请向主办方确认。', "Vérifiez les conditions de participation auprès de l’organisme.")}</p>
          <details className="catalog-details">
            <summary>{text('Source and skill evidence', '来源与技能依据', "Source et compétences associées")}</summary>
            <p>{text('Source time zone', '来源时区', "Fuseau horaire de la source")}: {item.timezone ?? text('Not stated', '未说明', "Non précisé")}</p>
            <p>{item.activity_type_ids.map(id => labelFor(ACTIVITY_TYPE_LABELS, id, lang)).join(' · ')} / {item.topic_ids.map(id => labelFor(TOPIC_LABELS, id, lang)).join(' · ')}</p>
            <p>{text('Skill evidence', '技能依据', "Éléments justificatifs")}: {item.classification_reasons.join(' · ') || text('Not stated', '未说明', "Non précisé")}</p>
            <p className="note">{text('Last verified', '最后核实', "Dernière vérification")}: {item.verified_at}</p>
            {config.mode === 'integration' ? <p className="note">{text('Review source', '审核来源', "Origine de la validation")}: {reviewLabel}</p> : null}
          </details>
          <div className="op-actions">{source && <a href={source} target="_blank" rel="noreferrer">{text('Original source', '原帖来源', "Source originale")}</a>}
            {registration && state !== 'ended' && state !== 'registration_closed' && <a href={registration} target="_blank" rel="noreferrer">{text('Registration details', '报名详情', "Détails de l’inscription")}</a>}
            <FavoriteButton type="opportunity" id={item.opportunity_id} />
            <button type="button" disabled={issue !== null} onClick={() => { try { downloadCalendar(item) } catch { setError(text('This event is no longer eligible for calendar export.', '该活动当前不满足日历导出条件。', "L’export de cet événement est désormais indisponible.")) } }}>{text('Download calendar (.ics)', '下载日历（.ics）', "Télécharger le calendrier (.ics)")}</button>
          </div>
          {issue && <p className="note">{text('Calendar unavailable: exact, reviewed start and end times are required; ended events cannot be exported.', '无法导出日历：需要已核实的精确开始与结束时间，且活动尚未结束。', "L’export exige des heures de début et de fin vérifiées et un événement encore à venir ou en cours.")}</p>}
          {!issue && <p className="note">{text('Downloaded calendars do not update when the organizer changes the event.', '主办方修改活动后，已下载的日历不会自动更新。', "Le calendrier téléchargé ne se met pas à jour si l’organisme modifie l’événement.")}</p>}
        </article>
      })}</div>
    </>}
  </>
}
