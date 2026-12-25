import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import './surface.css'

type Props = {
  title: string
  kind?: 'detail' | 'task' | 'confirm'
  subtitle?: ReactNode
  tools?: ReactNode
  children: ReactNode
  footer?: ReactNode
  onDismiss: () => void
  onBack?: () => void
  dismissible?: boolean
  historyEntry?: boolean
  className?: string
}

const labels = {
  zh: ['返回', '放大面板', '缩小面板'],
  en: ['Back', 'Expand panel', 'Shrink panel'],
  fr: ['Retour', 'Agrandir le panneau', 'Réduire le panneau'],
}

let sequence = Date.now()

/** Keep a same-URL history entry for Back. Never put the content or draft in history.
 * An explicit router navigation replaces or supersedes this entry and wins on close. */
function useSurfaceDialog(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  useLayoutEffect(() => { latest.current = props })
  useLayoutEffect(() => {
    const el = dialog.current!
    const opener = document.activeElement
    const marker = ++sequence
    const location = window.location
    const route = location.hash
    const oldUrl = location.href
    let active = true
    let armed = false
    el.showModal()
    heading.current?.focus({ preventScroll: true })
    function arm() {
      if (!active || latest.current.historyEntry === false || location.hash !== route) return
      try {
        // Reuse any stale marker left after a refresh or a Forward traversal.
        if (history.state?.surface) history.replaceState({ ...history.state, surface: marker }, '', location.href)
        else history.pushState({ ...history.state, surface: marker }, '', location.href)
        armed = true
      } catch { /* Native dialog controls remain usable in restricted browsers. */ }
    }
    function pop() {
      if (!armed || history.state?.surface === marker || location.hash !== route) return
      armed = false
      // A language toggle changes the document query (outside the router hash).
      // Keep the new language even if the platform dismisses the sheet with Back.
      const lang = document.documentElement.lang.split('-')[0]
      const url = new URL(location.href)
      if (url.searchParams.has('lang') && ['zh', 'fr', 'en'].includes(lang) && url.searchParams.get('lang') !== lang) {
        url.searchParams.set('lang', lang)
        history.replaceState(history.state, '', url)
      }
      const { onBack, onDismiss, dismissible } = latest.current
      if (dismissible !== false) (onBack ?? onDismiss)()
      // A busy task or a nested detail still needs an entry after going up one level.
      if (onBack || dismissible === false) queueMicrotask(arm)
    }
    window.addEventListener('popstate', pop)
    // StrictMode rehearses mount and cleanup before this task runs.
    queueMicrotask(arm)
    return () => {
      active = false
      window.removeEventListener('popstate', pop)
      el.close()
      if (opener instanceof HTMLElement && opener.isConnected && location.hash === route) {
        opener.focus({ preventScroll: true })
      }
      queueMicrotask(() => {
        if (armed && history.state?.surface === marker && location.hash === route) {
          const next = location.href
          if (oldUrl !== next) {
            window.addEventListener('popstate', () => {
              if (location.href === oldUrl) history.replaceState(history.state, '', next)
            }, { once: true })
          }
          history.back()
        }
      })
    }
  }, [])
  useLayoutEffect(() => {
    if (props.kind === 'task' || props.kind === 'confirm') {
      if (scroll.current) scroll.current.scrollTop = 0
      heading.current?.focus({ preventScroll: true })
    }
  }, [props.title, props.kind])
  return { dialog, heading, scroll }
}

export function Surface(props: Props) {
  const { kind = 'detail', title, subtitle, tools, children, footer, className = '',
    dismissible = true, onBack, onDismiss } = props
  const { t, lang } = useLanguage()
  const { dialog, heading, scroll } = useSurfaceDialog(props)
  const id = useId()
  const [large, setLarge] = useState(false)
  const [back, expand, shrink] = labels[lang]
  const outside = useRef(false)
  return <dialog ref={dialog} aria-labelledby={id} className={'surface surface-' + kind + ' ' + className}
    data-expanded={large} onCancel={event => {
      event.preventDefault()
      if (dismissible) (onBack ?? onDismiss)()
    }}
    onPointerDown={e => { outside.current = e.target === e.currentTarget }}
    onClick={e => {
      if (dismissible && kind === 'detail' && outside.current && e.currentTarget === e.target) onDismiss()
    }}>
    <div className="surface-frame">
      <div className="surface-top">
        <div className="surface-heading">
          {onBack && <button type="button" className="surface-icon" onClick={onBack} disabled={!dismissible} aria-label={back}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7"/></svg></button>}
          <div className="surface-copy">
            {subtitle && <div className="surface-subtitle">{subtitle}</div>}
            <h2 tabIndex={-1} id={id} ref={heading}>{title}</h2>
          </div>
          {kind === 'detail' && <button type="button" className="surface-icon surface-resize"
            onClick={() => setLarge(!large)} aria-label={large ? shrink : expand}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={large
              ? 'M4 10h6V4m4 16v-6h6' : 'M4 10V4h6m10 10v6h-6'}/></svg></button>}
          <button type="button" className="surface-icon" aria-label={t('menu.close')} onClick={onDismiss} disabled={!dismissible}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
          </button>
        </div>
        {tools && <div className="surface-tools">{tools}</div>}
      </div>
      <div className="surface-scroll" ref={scroll} tabIndex={0} role="region" aria-labelledby={id}>{children}</div>
      {footer && <div className="surface-footer">{footer}</div>}
    </div>
  </dialog>
}

export function ReadMore({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <>
    <button className="read-more" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {label} <span aria-hidden="true">›</span>
    </button>
    {open && <Surface title={title} subtitle={label} onDismiss={() => setOpen(false)}>{children}</Surface>}
  </>
}
