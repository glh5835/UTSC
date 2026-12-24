import { useEffect, useId, useRef, useState } from 'react'
import { FORMAT_LABELS, labelFor, TOPIC_LABELS, type BilingualLabel } from '../../data/labels'
import { useLanguage } from '../../i18n/LanguageContext'
import { EMPTY_OPPORTUNITY_FILTER, TYPE_GROUPS, type OpportunityFilter, type opportunityFacets } from './criteria'
import './opportunityFilters.css'

const TYPE_LABELS: Record<(typeof TYPE_GROUPS)[number], Required<BilingualLabel>> = {
  competition: { en: 'Competitions', zh: '比赛', fr: 'Concours' },
  talk: { en: 'Talks & workshops', zh: '讲座与工作坊', fr: 'Conférences et ateliers' },
  networking: { en: 'Careers & networking', zh: '求职与人脉', fr: 'Carrières et réseautage' },
  social: { en: 'Campus life', zh: '校园生活', fr: 'Vie sur le campus' },
  recruitment: { en: 'Recruitment & applications', zh: '招募与申请', fr: 'Recrutement et candidatures' },
  volunteering: { en: 'Volunteering', zh: '志愿服务', fr: 'Bénévolat' },
  research: { en: 'Research & labs', zh: '科研与实验室', fr: 'Recherche et laboratoires' },
  other: { en: 'Advising & info sessions', zh: '咨询与说明会', fr: 'Conseils et séances d’information' },
}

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
  facets: ReturnType<typeof opportunityFacets>
  isPackaged: boolean
  update: (next: Partial<OpportunityFilter>, replace?: boolean) => void
}

export function OpportunityFilters({ filter, facets, isPackaged, update }: OpportunityFiltersProps) {
  const { lang } = useLanguage()
  const text = (en: string, zh: string, fr: string) => ({ en, zh, fr })[lang]
  const [from, setFrom] = useState(filter.from)
  const [to, setTo] = useState(filter.to)
  const [invalidDates, setInvalidDates] = useState(false)
  const dateErrorId = useId()
  const periodNoteId = useId()
  const allTypesButton = useRef<HTMLButtonElement>(null)
  const moreFiltersSummary = useRef<HTMLElement>(null)
  const isHistory = filter.view === 'history'
  const hasCustomDates = Boolean(filter.from || filter.to)
  const advancedCount = filter.topics.length + filter.formats.length + Number(hasCustomDates)
  const periodNote = isHistory
    ? text('Future presets are available for current or all opportunities.', '未来时间预设适用于当前机会或全部机会。', 'Les périodes à venir sont disponibles pour les activités en cours ou pour toutes les activités.')
    : filter.time === 'deadline' && text(
      'Deadlines within 14 days from today (Toronto time).',
      '从今天起 14 天内截止，按多伦多时间计算。',
      'Dates limites dans les 14 jours à compter d’aujourd’hui (heure de Toronto).',
    )
  const unavailableChoices = (['formats', 'topics'] as const).flatMap(key => filter[key]
    .filter(value => (facets[key][value] ?? 0) === 0)
    .map(value => ({ key, value, label: labelFor(key === 'formats' ? FORMAT_LABELS : TOPIC_LABELS, value, lang) })))

  useEffect(() => {
    setFrom(filter.from)
    setTo(filter.to)
    setInvalidDates(false)
  }, [filter.from, filter.to, filter.time])

  function clearDateDraft() {
    setFrom('')
    setTo('')
    setInvalidDates(false)
  }

  function toggleChoice(key: 'types' | 'topics' | 'formats', value: string) {
    const selected = filter[key]
    update({ [key]: selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value] })
  }

  function checkboxChoices(key: 'topics' | 'formats', legend: string, values: string[], labels: Record<string, BilingualLabel>) {
    const choices = values.filter(value => (facets[key][value] ?? 0) > 0)
    if (choices.length === 0) return null
    return (
      <fieldset className="opportunity-filter-options">
        <legend>{legend}</legend>
        <div className="opportunity-filter-checkboxes">
          {choices.map(value => (
            <label key={value}>
              <input type="checkbox" value={value} checked={filter[key].includes(value)} onChange={() => toggleChoice(key, value)} />
              {labelFor(labels, value, lang)}
            </label>
          ))}
        </div>
      </fieldset>
    )
  }

  return (
    <section className="panel catalog-filters opportunity-filters" aria-label={text('Opportunity filters', '机会筛选', 'Filtres des activités')}>
      <div className="opportunity-filter-toolbar">
        <label className="opportunity-filter-search">
          <span>{text('Search title, description or organizer', '搜索标题、说明或组织', 'Rechercher un titre, une description ou un organisme')}</span>
          <input type="search" value={filter.q} onChange={event => update({ q: event.target.value }, true)} />
        </label>
        <label>
          <span>{text('Show', '显示范围', 'Afficher')}</span>
          <select value={filter.view} onChange={event => {
            const view = event.target.value as OpportunityFilter['view']
            update(view === 'history' ? { view, time: 'all' } : { view })
          }}>
            <option value="current">{text('Current', '当前机会', 'En cours')}</option>
            <option value="history">{text('History', '历史活动', 'Archives')}</option>
            <option value="all">
              {isPackaged
                ? text('All packaged records', '包内全部记录', 'Tous les enregistrements')
                : text('All opportunities', '全部机会', 'Toutes les activités')}
            </option>
          </select>
        </label>
        <button className="opportunity-filter-clear" type="button" onClick={() => {
          clearDateDraft()
          update(EMPTY_OPPORTUNITY_FILTER)
        }}>
          {text('Clear filters', '清空筛选', 'Effacer les filtres')}
        </button>
      </div>

      <fieldset className="opportunity-filter-options" aria-describedby={periodNote ? periodNoteId : undefined}>
        <legend>{text('Time', '时间', 'Période')}</legend>
        <div className="opportunity-filter-buttons">
          {TIME_PRESETS.map(value => (
            <button key={value} type="button" disabled={isHistory && value !== 'all'}
              aria-pressed={!hasCustomDates && filter.time === value} onClick={() => {
              clearDateDraft()
              update({ time: value, from: '', to: '' })
            }}>
              {TIME_LABELS[value][lang]}
            </button>
          ))}
        </div>
        {periodNote && <p id={periodNoteId} className="opportunity-filter-note">{periodNote}</p>}
      </fieldset>

      <fieldset className="opportunity-filter-options">
        <legend>{text('Activity type', '活动类型', 'Type d’activité')}</legend>
        <div className="opportunity-filter-buttons">
          <button ref={allTypesButton} type="button" aria-pressed={filter.types.length === 0} onClick={() => update({ types: [] })}>
            {text('All types', '全部类型', 'Tous les types')} <span className="opportunity-filter-count">{facets.allTypes}</span>
          </button>
          {TYPE_GROUPS.filter(value => (facets.types[value] ?? 0) > 0 || filter.types.includes(value)).map(value => (
            <button key={value} type="button" aria-pressed={filter.types.includes(value)} onClick={() => {
              if (!facets.types[value]) allTypesButton.current?.focus()
              toggleChoice('types', value)
            }}>
              {TYPE_LABELS[value][lang]} <span className="opportunity-filter-count">{facets.types[value] ?? 0}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <details className="opportunity-more-filters">
        <summary ref={moreFiltersSummary}>
          {text('More filters', '更多筛选', 'Plus de filtres')}
          {advancedCount > 0 && <span className="opportunity-filter-count">{advancedCount}</span>}
        </summary>
        <div className="opportunity-filter-extra">
          {checkboxChoices('formats', text('Format', '参与方式', 'Format'), FORMAT_OPTIONS, FORMAT_LABELS)}
          {checkboxChoices('topics', text('Topic', '主题', 'Thème'), Object.keys(TOPIC_LABELS), TOPIC_LABELS)}
          {unavailableChoices.length > 0 && (
            <fieldset className="opportunity-filter-options">
              <legend>{text('Selected filters with no matches', '已选但无匹配结果的条件', 'Filtres sélectionnés sans résultat')}</legend>
              <div className="opportunity-filter-buttons">
                {unavailableChoices.map(({ key, value, label }) => (
                  <button key={key + '-' + value} type="button" aria-label={text(`Remove ${label}`, `移除${label}`, `Retirer ${label}`)}
                    onClick={() => {
                      moreFiltersSummary.current?.focus()
                      toggleChoice(key, value)
                    }}>
                    {label} <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <form className="opportunity-date-filter" onSubmit={event => {
            event.preventDefault()
            if (from && to && from > to) {
              setInvalidDates(true)
              return
            }
            setInvalidDates(false)
            update({ time: 'all', from, to })
          }}>
            <fieldset className="opportunity-filter-options">
              <legend>{text('Custom dates', '自选日期', 'Dates personnalisées')}</legend>
              <div className="opportunity-filter-date-fields">
                <label>
                  <span>{text('Starts on or after', '开始日期自', 'À partir du')}</span>
                  <input type="date" value={from} aria-invalid={invalidDates || undefined}
                    aria-describedby={invalidDates ? dateErrorId : undefined}
                    onChange={event => { setFrom(event.target.value); setInvalidDates(false) }} />
                </label>
                <label>
                  <span>{text('Starts on or before', '开始日期至', 'Jusqu’au')}</span>
                  <input type="date" value={to} aria-invalid={invalidDates || undefined}
                    aria-describedby={invalidDates ? dateErrorId : undefined}
                    onChange={event => { setTo(event.target.value); setInvalidDates(false) }} />
                </label>
                <button type="submit">{text('Apply dates', '应用日期', 'Appliquer les dates')}</button>
              </div>
              {invalidDates && (
                <p id={dateErrorId} className="banner banner-warn" role="alert">
                  {text('Start date must not follow end date.', '起始日期不能晚于结束日期。', 'La date de début doit précéder ou égaler la date de fin.')}
                </p>
              )}
            </fieldset>
          </form>
        </div>
      </details>
    </section>
  )
}
