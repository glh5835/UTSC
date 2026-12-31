import { useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { useCompact } from '../../components/Pocket'
import { Surface } from '../../components/Surface'
import { useLanguage } from '../../i18n/LanguageContext'
import { catalogRange, chooseCategory, pageLinks, setCatalogPage } from './catalogPagination'
import type { useCatalogParams } from './useCatalogParams'
import './catalogNavigation.css'

export interface CategoryOptions {
  title: string
  allLabel: string
  allCount: number
  items: { value: string; label: string; count: number }[]
  selected: string[]
  multiple?: boolean
  resultCount?: (values: string[]) => number
  onChange: (values: string[], replace: boolean) => void
}

const labels = {
  zh: { change: '切换分类', apply: '查看结果', multiple: '可多选', selected: '已选 {n} 类',
    previous: '上一页', next: '下一页', page: '第 {n} 页', jump: '选择页码', nav: '结果分页' },
  en: { change: 'Change category', apply: 'Show results', multiple: 'Choose one or more', selected: '{n} selected',
    previous: 'Previous', next: 'Next', page: 'Page {n}', jump: 'Select page', nav: 'Results pages' },
  fr: { change: 'Changer de catégorie', apply: 'Voir les résultats', multiple: 'Plusieurs choix possibles', selected: '{n} catégories',
    previous: 'Précédente', next: 'Suivante', page: 'Page {n}', jump: 'Choisir une page', nav: 'Pagination des résultats' },
}

function Chevron({ direction }: { direction: 'back' | 'next' | 'down' }) {
  return <svg className={'catalog-chevron to-' + direction} width="18" height="18" viewBox="0 0 24 24"
    aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 5 7 7-7 7" />
  </svg>
}

// Only explicit paging and sheet submissions move focus. Leave typing, inline
// filters, Back/Forward and dismissed dialogs to their existing focus handlers.
function showResults() {
  const target = document.querySelector<HTMLElement>(
    'main .catalog-results-head, main .catalog-filters ~ .empty-state')
  if (!target || document.querySelector('dialog[open]')) return
  target.tabIndex = -1
  target.focus({ preventScroll: true })
  target.scrollIntoView({ block: 'start', behavior: 'instant' })
}

function CategoryChoices({ options, selected, onPick, sheet = false }: {
  options: CategoryOptions
  selected: string[]
  onPick: (values: string[]) => void
  sheet?: boolean
}) {
  const { lang } = useLanguage()
  const all = useRef<HTMLButtonElement>(null)
  const entries = [{ value: '', label: options.allLabel, count: options.allCount }, ...options.items]
  return <fieldset className="catalog-categories">
    <legend>{options.title}{options.multiple && <span> · {labels[lang].multiple}</span>}</legend>
    <div className="catalog-category-list">
      {entries.map(({ value, label, count }) => {
        const active = value ? selected.includes(value) : selected.length === 0
        return <button key={value} ref={value ? undefined : all} type="button" aria-pressed={active}
          onClick={() => {
            if (active && (!value || !options.multiple)) return
            if (!sheet && !count && active) all.current?.focus()
            onPick(chooseCategory(selected, value, options.multiple))
          }}>
          {sheet && <svg className="catalog-check" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            {active && <path d="m3 9 4 4 8-8" fill="none" stroke="currentColor" strokeWidth="2" />}
          </svg>}
          <span>{label}</span><span className="catalog-category-count">{count}</span>
        </button>
      })}
    </div>
  </fieldset>
}

function CategoryPicker({ options, bottom = false }: { options: CategoryOptions; bottom?: boolean }) {
  const { lang } = useLanguage()
  const copy = labels[lang]
  const [draft, setDraft] = useState<string[] | null>(null)
  const { selected, items, allLabel } = options
  const current = selected.length > 1 ? copy.selected.replace('{n}', String(selected.length))
    : items.find(entry => entry.value === selected[0])?.label ?? allLabel
  const count = draft && (draft.length === 0 ? options.allCount : options.resultCount?.(draft)
    ?? (draft.length === 1 ? items.find(item => item.value === draft[0])?.count : undefined))
  return <>
    <button type="button" className="catalog-category-open" aria-haspopup="dialog"
      aria-label={bottom ? copy.change : options.title + ' · ' + current}
      onClick={() => setDraft(selected)}>
      <span>{bottom ? copy.change : current}</span><Chevron direction="down" />
    </button>
    {draft && <Surface kind="detail" title={options.title} className="catalog-category-sheet"
      onDismiss={() => setDraft(null)}
      footer={<div className="cf-actions">
        <button type="button" onClick={() => setDraft(null)}>{{ zh: '取消', en: 'Cancel', fr: 'Annuler' }[lang]}</button>
        <button type="submit" aria-live="polite" onClick={() => {
          options.onChange(draft, true)
          setDraft(null)
        }}>{copy.apply}{count != null && ' (' + count + ')'}</button>
      </div>}>
      <CategoryChoices options={options} selected={draft} onPick={setDraft} sheet />
    </Surface>}
  </>
}

export function CatalogCategories({ options }: { options: CategoryOptions }) {
  const compact = useCompact()
  return compact ? <CategoryPicker options={options} /> :
    <CategoryChoices options={options} selected={options.selected} onPick={values => options.onChange(values, false)} />
}

export function useCatalogPagination(params: URLSearchParams, update: ReturnType<typeof useCatalogParams>['update'],
  total: number, size: number) {
  const range = catalogRange(params, total, size)
  const { key } = useLocation()
  const action = useNavigationType()
  const pendingFocus = useRef(false)
  // Wait for the router entry, not just the optimistic result list. This also
  // lets the original page retain its scroll position on a quick Back.
  useLayoutEffect(() => {
    if (pendingFocus.current && action !== 'POP') showResults()
    pendingFocus.current = false
  }, [key, action])
  function focusAfterChange() { pendingFocus.current = true }
  function go(page: number) {
    if (page === range.page || page < 1 || page > range.pages) return
    focusAfterChange()
    update(next => setCatalogPage(next, page))
  }
  return { ...range, go, focusAfterChange }
}

type Paging = ReturnType<typeof useCatalogPagination>

function PageControls({ paging, bottom }: { paging: Paging; bottom: boolean }) {
  const { lang } = useLanguage()
  const compact = useCompact()
  const copy = labels[lang]
  const { page, pages, go } = paging
  const numbers = bottom && !compact
  const name = (index: number) => copy.page.replace('{n}', String(index))
  if (pages <= 1) return null
  return <nav className="catalog-pagination" aria-label={copy.nav}>
    <button type="button" aria-label={copy.previous} disabled={page === 1} onClick={() => go(page - 1)}>
      <Chevron direction="back" />{bottom && <span>{copy.previous}</span>}
    </button>
    {numbers ? pageLinks(page, pages).map((index, position) => index ?
      <button key={index} type="button" aria-label={name(index)} aria-current={page === index ? 'page' : undefined}
        onClick={() => go(index)}>{index}</button> : <span key={'gap' + position}>…</span>)
      : <label className="catalog-page-select">
        <span aria-hidden="true">{page} / {pages}</span><Chevron direction="down" />
        <select value={page} aria-label={copy.jump} onChange={e => go(Number(e.target.value))}>
          {Array.from({ length: pages }, (_, i) =>
            <option key={i} value={i + 1}>{name(i + 1)} / {pages}</option>)}
        </select>
      </label>}
    <button type="button" aria-label={copy.next} disabled={page === pages} onClick={() => go(page + 1)}>
      {bottom && <span>{copy.next}</span>}<Chevron direction="next" />
    </button>
  </nav>
}

export function CatalogPager({ paging, options, bottom = false }: {
  paging: Paging
  options: CategoryOptions
  bottom?: boolean
}) {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  if (bottom) return <div className="catalog-results-foot">
    <PageControls paging={paging} bottom />
    <CategoryPicker options={options} bottom />
  </div>
  const { start, end, total, pages } = paging
  return <div className="catalog-count catalog-results-head" tabIndex={-1}>
    <span role="status" aria-atomic="true">
      {compact && pages > 1
        ? <span className="catalog-range">
          {start + 1 === end ? end : (start + 1) + '–' + end} / {total}{lang === 'zh' && ' 条'}
        </span>
        : <>{t('catalog.results', { count: total })}
          {pages > 1 && <span className="catalog-range"> · {start + 1}{start + 1 !== end && '–' + end}</span>}</>}
    </span>
    <PageControls paging={paging} bottom={false} />
  </div>
}
