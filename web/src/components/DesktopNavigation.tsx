import { useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import type { TxKey } from '../i18n/en'
import { isCourseSuitePath } from '../features/planner/CourseTabs'
import { closeOverlayLink } from './overlayNavigation'
import { currentMarketView } from '../features/market/marketViews'
import { parseFilter } from '../features/market/filterParams'
import './desktopNavigation.css'

type Group = 'market' | 'courses' | 'me'
type Item = { to: string; label: TxKey }
type Column = { title?: TxKey; links: Item[] }

const sharedMarketKeys = new Set(['from', 'to', 'dates', 'area', 'level', 'dataset'])
export function desktopMarketDestination(target: string, pathname: string, search: string) {
  if (pathname !== '/market') return target
  const next = new URLSearchParams(search)
  if (target === '/compare') {
    const shared = new URLSearchParams()
    next.forEach((value, key) => { if (sharedMarketKeys.has(key)) shared.append(key, value) })
    return '/compare' + (shared.size ? '?' + shared.toString() : '')
  }
  const view = new URLSearchParams(target.split('?')[1]).get('view')
  if (!view) return target
  next.set('view', view)
  return '/market?' + next.toString()
}

export function desktopNavigationGroup(pathname: string): Group | null {
  if (isCourseSuitePath(pathname)) return 'courses'
  if (['/market', '/compare', '/trends', '/digest'].includes(pathname)) return 'market'
  if (['/me', '/profile', '/favorites', '/account', '/me/email', '/weekly'].includes(pathname)) return 'me'
  return null
}

function PlainLink({ item, short }: { item: Item; short: TxKey }) {
  const { t } = useLanguage()
  return <NavLink to={item.to} end aria-label={t(item.label)}>
    <span className="desktop-nav-full">{t(item.label)}</span><span className="desktop-nav-short">{t(short)}</span>
  </NavLink>
}

export function DesktopNavigation({ publicOnly = false, signedIn = false }: { publicOnly?: boolean; signedIn?: boolean }) {
  const { t } = useLanguage()
  const { pathname, search, hash, key } = useLocation()
  const [open, setOpen] = useState<Group | null>(null)
  const pinned = useRef<Group | null>(null)
  const nav = useRef<HTMLDivElement>(null)
  const triggers = useRef<Partial<Record<Group, HTMLButtonElement | null>>>({})
  const panelId = useId()
  const group = desktopNavigationGroup(pathname)
  const current = pathname + search + hash
  const marketParams = new URLSearchParams(search)
  const marketView = pathname === '/market' ? currentMarketView(marketParams, parseFilter(marketParams)) : null
  function close() { pinned.current = null; setOpen(null) }
  useEffect(() => { close() }, [key])
  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (!nav.current?.contains(event.target as Node)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      event.preventDefault()
      close()
      triggers.current[open]?.focus()
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const market: Column[] = [
    { title: 'desktop.official', links: [{ to: '/market?view=official', label: 'desktop.officialTrends' }] },
    { title: 'desktop.samples', links: [
      { to: '/compare', label: 'desktop.directionCompare' },
      { to: '/market?view=technical', label: 'overview.tech' },
      { to: '/market?view=soft', label: 'overview.soft' },
    ] },
  ]
  const courses: Column[] = [{ links: [
    { to: '/planner', label: 'plan.title' }, { to: '/course-map', label: 'course.map' },
    { to: '/pathways', label: 'nav.pathways' }, { to: '/courses', label: 'desktop.catalog' },
  ] }]
  const me: Column[] = [{ links: [
    ...(!publicOnly && signedIn ? [{ to: '/profile', label: 'nav.profile' as const }, { to: '/favorites', label: 'nav.favorites' as const }] : []),
    { to: '/me/email', label: publicOnly ? 'desktop.emailPreview' : signedIn ? 'my.email' : 'desktop.emailSignIn' }, { to: '/me', label: 'desktop.settings' },
  ] }]

  function disclose(id: Group, title: TxKey, short: TxKey, defaultPath: string, columns: Column[]) {
    const active = group === id
    const isDefault = pathname === defaultPath
    const destination = isDefault && id !== 'market' ? current : defaultPath
    return <li className="desktop-nav-group" data-group={id} data-active={active || undefined}
      onPointerEnter={event => {
        if (event.pointerType !== 'mouse' || open === id) return
        // Mouse travel must not remove a keyboard-focused link from another panel.
        if (open && nav.current?.querySelector(`[data-group="${open}"] .desktop-nav-panel`)?.contains(document.activeElement)) return
        pinned.current = null
        setOpen(id)
      }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && pinned.current !== id && !event.currentTarget.contains(document.activeElement))
          setOpen(value => value === id ? null : value)
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          if (pinned.current === id) pinned.current = null
          setOpen(value => value === id ? null : value)
        }
      }}>
      <div className="desktop-nav-trigger">
        <Link to={destination} className={id === 'me' ? 'my-menu' : undefined} aria-label={t(title)}
          aria-current={isDefault ? 'page' : active ? 'location' : undefined}
          onClick={event => closeOverlayLink(event, current, destination, close)}>
          <span className="desktop-nav-full">{t(title)}</span><span className="desktop-nav-short">{t(short)}</span>
        </Link>
        <button type="button" ref={element => { triggers.current[id] = element }}
          aria-label={t('desktop.expand', { section: t(title) })} aria-expanded={open === id}
          aria-controls={open === id ? panelId + id : undefined}
          onClick={() => {
            if (open === id && pinned.current === id) close()
            else { pinned.current = id; setOpen(id) }
          }}>
          <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m4 6 4 4 4-4" /></svg>
        </button>
      </div>
      {open === id && <div id={panelId + id} className="desktop-nav-panel" data-columns={columns.length}>
        {columns.map((column, index) => <div key={index} className="desktop-nav-column">
          {column.title && <p>{t(column.title)}</p>}
          {column.links.map((item, itemIndex) => {
            const to = id === 'market' ? desktopMarketDestination(item.to, pathname, search)
              : pathname === item.to ? current : item.to
            const selected = to === current || (id === 'market' && marketView !== null &&
              new URLSearchParams(item.to.split('?')[1]).get('view') === marketView)
            return <Link key={item.to + itemIndex} to={to} aria-current={selected ? 'page' : undefined}
              className={item.to === '/courses' ? 'desktop-nav-secondary' : undefined}
              onClick={event => closeOverlayLink(event, current, to, close)}>{t(item.label)}</Link>
          })}
        </div>)}
      </div>}
    </li>
  }

  return <div className="desktop-navigation" ref={nav}>
    <Link className="site-title desktop-brand" to="/" aria-label={t('app.title')}>UTSC Navigator</Link>
    <nav aria-label={t('app.primaryNav')} className="site-nav desktop-primary">
      <ul>
        <li><PlainLink item={{ to: '/', label: 'nav.home' }} short="pocket.home" /></li>
        {disclose('market', 'nav.market', 'pocket.market', '/market', market)}
        {disclose('courses', 'nav.courses', 'pocket.courses', '/planner', courses)}
        <li><PlainLink item={{ to: '/resources', label: 'nav.resources' }} short="pocket.resources" /></li>
        <li><PlainLink item={{ to: '/opportunities', label: 'nav.opportunities' }} short="pocket.opportunities" /></li>
        {disclose('me', 'nav.me', 'pocket.me', '/me', me)}
      </ul>
    </nav>
  </div>
}
