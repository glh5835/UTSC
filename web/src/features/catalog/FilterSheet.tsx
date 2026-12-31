import { useId, useState, type ReactNode } from 'react'
import { Surface } from '../../components/Surface'
import { useLanguage } from '../../i18n/LanguageContext'
import './filterSheet.css'

type Props<T extends object> = {
  title: string
  value: T
  reset: T
  summary: string[]
  count: (next: T) => number
  onApply: (next: T) => void
  validate?: (next: T) => string | null
  children: (draft: T, change: (patch: Partial<T>) => void, errorId?: string) => ReactNode
  action?: (draft: T, count: number) => string
}

/** Keep the page and URL on the committed value until a valid draft is applied. */
export function FilterSheet<T extends object>({ title, value, reset, summary, count, onApply, validate, children, action }: Props<T>) {
  const { lang } = useLanguage()
  const [draft, setDraft] = useState<T | null>(null)
  const id = useId()
  const error = draft ? validate?.(draft) : null
  const total = draft && !error ? count(draft) : 0
  const applyLabel = draft && action ? action(draft, total) : {
    zh: `查看 ${total} 条结果`,
    en: `Show ${total} result${total === 1 ? '' : 's'}`,
    fr: `Voir ${total} résultat${total > 1 ? 's' : ''}`,
  }[lang]
  return <>
    <div className="cf-trigger">
      <button type="button" aria-haspopup="dialog" onClick={() => setDraft({ ...value })}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M3 7h4m5 0h9M3 17h10m5 0h3"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>
        </svg>
        {title}<span className="cf-badge">{summary.length}</span>
      </button>
      {!!summary.length && <span className="cf-summary">{summary.slice(0, 3).join(' · ')}{summary.length > 3 && ' +' + (summary.length - 3)}</span>}
    </div>
    {draft && <Surface title={title} kind="detail" onDismiss={() => setDraft(null)}
      footer={<div className="cf-actions">
        <button type="button" onClick={() => setDraft({ ...reset })}>{{ zh: '重置', en: 'Reset', fr: 'Réinitialiser' }[lang]}</button>
        <button type="submit" form={id} disabled={!!error} aria-live="polite">
          {error ? { zh: '请检查日期', en: 'Check dates', fr: 'Vérifier les dates' }[lang] : applyLabel}
        </button>
      </div>}>
      <form id={id} className="cf-fields" onSubmit={event => {
        event.preventDefault()
        if (error) return
        onApply(draft)
        setDraft(null)
      }}>
        {children(draft, patch => setDraft(prev => prev && { ...prev, ...patch }), error ? id + '-error' : undefined)}
        {error && <p role="alert" id={id + '-error'} className="banner banner-error">{error}</p>}
      </form>
    </Surface>}
  </>
}
