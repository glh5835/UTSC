import { useCompact } from '../../components/Pocket'
import { useLanguage } from '../../i18n/LanguageContext'
import { labelFor, CAREER_LEVEL_LABELS, MARKET_AREA_LABELS, ROLE_LABELS, type BilingualLabel } from '../../data/labels'
import type { UtscBundle } from '../../data/types'
import { FilterSheet } from '../catalog/FilterSheet'
import {
  roleOptions,
  EMPTY_FILTER,
  FORMAL_CAREER_LEVELS,
  MARKET_AREAS,
  formalJobs,
  type MarketFilter,
} from './criteria'
import { toggleInDimension, validateDateRange } from './filterParams'
import './marketFilters.css'

type Props = {
  filter: MarketFilter
  onChange: (next: MarketFilter) => void
  bundle: UtscBundle
  compareMode?: boolean
  timeline?: boolean
  implicitRange?: boolean
}

export function FilterPanel({ filter, onChange, bundle, compareMode, timeline, implicitRange }: Props) {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  const chooseRoles = !compareMode || compact
  const summary = [
    ...(chooseRoles ? filter.roles.map(id => labelFor(ROLE_LABELS, id, lang)) : []),
    ...filter.areas.map(id => labelFor(MARKET_AREA_LABELS, id, lang)),
    ...filter.levels.map(id => labelFor(CAREER_LEVEL_LABELS, id, lang)),
    ...(!implicitRange && (filter.postedFrom || filter.postedTo) ? [[filter.postedFrom || '…', filter.postedTo || '…'].join(' – ')] : []),
    ...(implicitRange === false && !filter.postedFrom && !filter.postedTo ? [t('market.allDates')] : []),
  ]
  const title = compareMode && compact
    ? { en: 'Roles and filters', zh: '方向与筛选', fr: 'Métiers et filtres' }[lang]
    : t('market.filterHeading')

  function dimension<T extends string>(
    legend: string, empty: string, options: readonly T[], labels: Record<string, BilingualLabel>,
    selected: T[], onToggle: (value: T) => void, comparing = false,
  ) {
    return <fieldset className="market-dimension">
      <legend>{legend} <span className="chip chip-muted">
        {comparing ? selected.length : selected.length ? t('market.orSemantics') : empty}
      </span></legend>
      {comparing && <p className="note" hidden>{t('compare.pickNote')}</p>}
      <div className="market-option-row">
        {options.map(id => <label key={id} className="market-option">
          <input type="checkbox" checked={selected.includes(id)} onChange={() => onToggle(id)} />
          <span className="market-option-copy">{labelFor(labels, id, lang)}</span>
        </label>)}
      </div>
    </fieldset>
  }
  return <div className="panel market-filter-summary">
    <FilterSheet title={title} value={filter} summary={summary} onApply={onChange}
      reset={chooseRoles ? EMPTY_FILTER : { ...EMPTY_FILTER, roles: filter.roles }}
      validate={draft => {
        const issue = validateDateRange(draft.postedFrom ?? '', draft.postedTo ?? '')
        return issue === 'invalid_date' ? t('market.dateRangeInvalid') : issue ? t('market.dateRangeReversed') : null
      }}
      count={draft => {
        const jobs = formalJobs(bundle, draft)
        return timeline ? jobs.filter(job => job.posted_date && job.posted_precision !== 'unknown').length : jobs.length
      }}
      action={(draft, n) => compareMode && draft.roles.length < 2
        ? { en: 'Apply', zh: '应用筛选', fr: 'Appliquer' }[lang]
        : { en: `Show ${n} posting${n === 1 ? '' : 's'}`, zh: `查看 ${n} 个岗位`, fr: `Voir ${n} offre${n > 1 ? 's' : ''}` }[lang]}>
      {(draft, change, errorId) => <div className="market-filter market-choice-panel">
        <p className="note" hidden>{t('market.filterSemanticsNote')}</p>
        {chooseRoles && dimension(t(compareMode ? 'compare.pickHeading' : 'market.dimension.role'), t('market.allRoles'),
          roleOptions([...filter.roles, ...draft.roles]), ROLE_LABELS, draft.roles, id => change({ roles: toggleInDimension(draft.roles, id) }), compareMode)}
        {dimension(t('market.dimension.area'), t('market.allAreas'), MARKET_AREAS, MARKET_AREA_LABELS,
          draft.areas, id => change({ areas: toggleInDimension(draft.areas, id) }))}
        {dimension(t('market.dimension.level'), t('market.allLevels'), FORMAL_CAREER_LEVELS, CAREER_LEVEL_LABELS,
          draft.levels, id => change({ levels: toggleInDimension(draft.levels, id) }))}
        <fieldset className="market-dimension">
          <legend>{t('market.dimension.date')} <span className="chip chip-muted">
            {t(draft.postedFrom || draft.postedTo ? 'market.inclusiveBounds' : 'market.allDates')}
          </span></legend>
          <div className="market-date-row">
            <label className="cf-select">
              <span>{t('market.dateFrom')}</span>
              <input type="date" value={draft.postedFrom ?? ''} aria-invalid={!!errorId} aria-describedby={errorId}
                onChange={event => change({ postedFrom: event.target.value || null, useFirstSeenForUnknown: false })} />
            </label>
            <label className="cf-select">
              <span>{t('market.dateTo')}</span>
              <input type="date" value={draft.postedTo ?? ''} aria-invalid={!!errorId} aria-describedby={errorId}
                onChange={event => change({ postedTo: event.target.value || null, useFirstSeenForUnknown: false })} />
            </label>
          </div>
          <p className="note">{t(draft.useFirstSeenForUnknown ? 'market.defaultDateNote' : 'market.dateNote')}</p>
        </fieldset>
      </div>}
    </FilterSheet>
  </div>
}
