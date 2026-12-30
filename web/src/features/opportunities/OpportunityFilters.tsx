import { useId } from 'react'
import { FORMAT_LABELS, labelFor, TOPIC_LABELS, type BilingualLabel } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import type { Lang } from '../../i18n/lang'
import { EMPTY_OPPORTUNITY_FILTER, TYPE_GROUPS, type OpportunityFilter, type opportunityFacets } from './criteria'
import { TYPE_LABELS } from './typeLabels'
import { useCompact } from '../../components/Pocket'
import { CatalogCategories, type CategoryOptions } from '../catalog/CatalogNavigation'
import { FilterSheet } from '../catalog/FilterSheet'
import { validateDateRange } from '../market/filterParams'
import './opportunityFilters.css'

const TIME_PRESETS = ['all', '7', '30', 'deadline'] as const
const TIME_LABELS: Record<OpportunityFilter['time'], Required<BilingualLabel>> = {
  all: { en: 'Any time', zh: '全部时间', fr: 'Toutes les dates' },
  '7': { en: 'Next 7 days', zh: '未来 7 天', fr: '7 prochains jours' },
  '30': { en: 'Next 30 days', zh: '未来 30 天', fr: '30 prochains jours' },
  deadline: { en: 'Closing soon', zh: '即将截止', fr: 'Échéance proche' },
}
const FORMAT_OPTIONS = ['in_person', 'online', 'hybrid']

interface OpportunityFiltersProps {
  filter: OpportunityFilter
  categories: CategoryOptions
  facetsFor: (draft: OpportunityFilter) => ReturnType<typeof opportunityFacets>
  count: (draft: OpportunityFilter) => number
  isPackaged: boolean
  update: (next: Partial<OpportunityFilter>, replace?: boolean) => void
}

export function opportunityCategoryOptions(
  filter: OpportunityFilter,
  facets: ReturnType<typeof opportunityFacets>,
  lang: Lang,
  update: OpportunityFiltersProps['update'],
): CategoryOptions {
  return {
    title: { en: 'Activity type', zh: '活动类型', fr: 'Type d’activité' }[lang],
    allLabel: { en: 'All types', zh: '全部类型', fr: 'Tous les types' }[lang],
    allCount: facets.allTypes,
    items: TYPE_GROUPS
      .filter(value => facets.types[value] > 0 || filter.types.includes(value))
      .map(value => ({ value, label: TYPE_LABELS[value][lang], count: facets.types[value] ?? 0 })),
    selected: filter.types,
    onChange: (types, replace) => update({ types }, replace),
    multiple: true,
  }
}

function ViewChoice({ value, update, isPackaged }: {
  value: OpportunityFilter['view']
  update: OpportunityFiltersProps['update']
  isPackaged: boolean
}) {
  const { lang } = useLanguage()
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  return <label className="cf-select">
    <span>{text('Show', '显示范围', 'Afficher')}</span>
    <select value={value} onChange={event => {
      const view = event.target.value as OpportunityFilter['view']
      update(view === 'history' ? { view, time: 'all' } : { view })
    }}>
      <option value="current">{text('Current', '当前机会', 'En cours')}</option>
      <option value="history">{text('History', '历史活动', 'Archives')}</option>
      <option value="all">{isPackaged
        ? text('All packaged records', '包内全部记录', 'Tous les enregistrements')
        : text('All opportunities', '全部机会', 'Toutes les activités')}</option>
    </select>
  </label>
}

function TimeChoices({ filter, update }: {
  filter: OpportunityFilter
  update: OpportunityFiltersProps['update']
}) {
  const { lang } = useLanguage()
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const periodNoteId = useId()
  const isHistory = filter.view === 'history'
  const hasCustomDates = Boolean(filter.from || filter.to)
  const periodNote = isHistory
    ? text('Future presets are available for current or all opportunities.', '未来时间预设适用于当前机会或全部机会。', 'Les périodes à venir sont disponibles pour les activités en cours ou pour toutes les activités.')
    : filter.time === 'deadline' && text(
      'Deadlines within 14 days from today (Toronto time).',
      '从今天起 14 天内截止，按多伦多时间计算。',
      'Dates limites dans les 14 jours à compter d’aujourd’hui (heure de Toronto).',
    )
  return <fieldset className="opportunity-filter-options" aria-describedby={periodNote ? periodNoteId : undefined}>
    <legend>{text('Time', '时间', 'Période')}</legend>
    <div className="opportunity-filter-buttons">
      {TIME_PRESETS.map(value => (
        <button key={value} type="button" disabled={isHistory && value !== 'all'}
          aria-pressed={!hasCustomDates && filter.time === value}
          onClick={() => update({ time: value, from: '', to: '' })}>
          {TIME_LABELS[value][lang]}
        </button>
      ))}
    </div>
    {periodNote && <p id={periodNoteId} className="opportunity-filter-note">{periodNote}</p>}
  </fieldset>
}

function AdvancedChoices({ filter, update, facets, errorId }: {
  filter: OpportunityFilter
  update: OpportunityFiltersProps['update']
  facets: ReturnType<typeof opportunityFacets>
  errorId?: string
}) {
  const { lang } = useLanguage()
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]

  function checkboxChoices(key: 'topics' | 'formats', legend: string, values: string[], labels: Record<string, BilingualLabel>) {
    const selected = filter[key]
    const choices = values.filter(value => (facets[key][value] ?? 0) > 0 || selected.includes(value))
    if (!choices.length) return null
    return <fieldset className="opportunity-filter-options">
      <legend>{legend}</legend>
      <div className="opportunity-filter-checkboxes">
        {choices.map(value => (
          <label key={value}>
            <input type="checkbox" value={value} checked={selected.includes(value)} onChange={event => {
              if (!facets[key][value]) event.currentTarget.form?.querySelector('select')?.focus()
              update({ [key]: selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value] })
            }} />
            {labelFor(labels, value, lang)}
            <span className="opportunity-filter-count">{facets[key][value] ?? 0}</span>
          </label>
        ))}
      </div>
    </fieldset>
  }

  return <>
    {checkboxChoices('formats', text('Format', '参与方式', 'Format'), FORMAT_OPTIONS, FORMAT_LABELS)}
    {checkboxChoices('topics', text('Topic', '主题', 'Thème'), Object.keys(TOPIC_LABELS), TOPIC_LABELS)}
    <fieldset className="opportunity-filter-options">
      <legend>{text('Custom dates', '自选日期', 'Dates personnalisées')}</legend>
      <div className="opportunity-filter-date-fields">
        <label><span>{text('Starts on or after', '开始日期自', 'À partir du')}</span>
          <input type="date" value={filter.from} aria-invalid={!!errorId} aria-describedby={errorId}
            onChange={event => update({ time: 'all', from: event.target.value })} />
        </label>
        <label><span>{text('Starts on or before', '开始日期至', 'Jusqu’au')}</span>
          <input type="date" value={filter.to} aria-invalid={!!errorId} aria-describedby={errorId}
            onChange={event => update({ time: 'all', to: event.target.value })} />
        </label>
      </div>
    </fieldset>
  </>
}

export function OpportunityFilters({ filter, categories, facetsFor, count, isPackaged, update }: OpportunityFiltersProps) {
  const { lang, t } = useLanguage()
  const compact = useCompact()
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const title = text('Opportunity filters', '机会筛选', 'Filtres des activités')
  const summary = [
    ...filter.formats.map(id => labelFor(FORMAT_LABELS, id, lang)),
    ...filter.topics.map(id => labelFor(TOPIC_LABELS, id, lang)),
    filter.from || filter.to ? [filter.from || '…', filter.to || '…'].join(' – ') : '',
    filter.view === 'history' ? text('History', '历史活动', 'Archives') :
      filter.view === 'all' ? text('All opportunities', '全部机会', 'Toutes les activités') : '',
    filter.time !== 'all' ? TIME_LABELS[filter.time][lang] : '',
  ].filter(Boolean)
  const moreFilters = <FilterSheet title={text('More filters', '更多筛选', 'Plus de filtres')} value={filter} summary={summary}
    reset={{ ...EMPTY_OPPORTUNITY_FILTER, q: filter.q, types: filter.types }} count={count} onApply={next => update(next, true)}
    validate={({ from, to }) => {
      const error = validateDateRange(from, to)
      return error === 'invalid_date' ? t('market.dateRangeInvalid') : error ? t('market.dateRangeReversed') : null
    }}>
    {(draft, change, errorId) => <>
      <ViewChoice value={draft.view} update={change} isPackaged={isPackaged} />
      <TimeChoices filter={draft} update={change} />
      <AdvancedChoices filter={draft} update={change} facets={facetsFor(draft)} errorId={errorId} />
    </>}
  </FilterSheet>

  return <section className="panel catalog-filters opportunity-filters" aria-label={title}>
    <CatalogCategories options={categories} />
    {compact && moreFilters}
    <div className="opportunity-filter-toolbar">
      <label className="opportunity-filter-search">
        <span>{text('Search title, description or organizer', '搜索标题、说明或组织', 'Rechercher un titre, une description ou un organisme')}</span>
        <input type="search" value={filter.q} onChange={event => update({ q: event.target.value }, true)} />
      </label>
      {!compact && <>
        <ViewChoice value={filter.view} update={update} isPackaged={isPackaged} />
        <button className="opportunity-filter-clear" type="button" onClick={() => update(EMPTY_OPPORTUNITY_FILTER)}>
          {text('Clear filters', '清空筛选', 'Effacer les filtres')}
        </button>
      </>}
    </div>
    {!compact && <TimeChoices filter={filter} update={update} />}
    {!compact && moreFilters}
  </section>
}
