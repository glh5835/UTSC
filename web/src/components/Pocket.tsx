import { GuideStack } from './GuideStack'
import { Surface } from './Surface'
import { closeOverlayLink } from './overlayNavigation'
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { useDataVersion } from '../data/DataVersionContext'
import { weeklyStrings } from '../features/email/weeklyStrings'

const narrow = () => window.matchMedia('(max-width: 820px)')
function subscribe(update: () => void) {
  const media = narrow()
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}
export function useCompact() {
  return useSyncExternalStore(subscribe, () => narrow().matches, () => false)
}

const paths = {
  jobs: 'M4 6h16v14H4zM9 6V3h6v3M4 11h16M10 11v3h4v-3',
  home: 'M3 10 12 3l9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 15q3 4 6 0',
  market: 'M3 20h18M5 16v-4m7 4V9m7 7V5M4 8l6-5 4 2 6-3',
  resources: 'M12 6Q8 3 2 5v15q5-2 10 1 5-3 10-1V5q-6-2-10 1v15',
  opportunities: 'M4 6h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM8 6V3h8v3M2 11q10 4 20 0M12 12v3',
  me: 'M17 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 21q1-6 9-6t9 6',
  trends: 'M3 18 10 11l4 4 7-10M14 5h7v7',
  compare: 'M3 7h17l-4-4m5 14H4l4 4M4 7v5m16 5v-5',
  courses: 'm2 9 10-5 10 5-10 5zM6 12v5q6 5 12 0v-5m4-3v7',
  pathways: 'M7 20a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM7 20h10a4 4 0 0 0 0-8H7a4 4 0 0 1 0-8h12m-3-3 3 3-3 3',
  profile: 'M3 5h18v14H3zM6 15q2-3 5 0M10 10a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0M14 10h4m-4 4h3',
  favorites: 'M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-5z',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  sample: 'M3 4h18v16H3zM3 10h18m-18 5h18M9 10v10',
  menu: 'M4 6h16M4 12h16M4 18h16',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  settings: 'M3 7h5m4 0h9M3 17h10m4 0h4M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m5 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  close: 'M6 6l12 12M18 6 6 18',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  next: 'm9 5 7 7-7 7',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5',
}
export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

const tabs = ['home','market','resources','opportunities'] as const
const quick = ['compare','courses'] as const
const personal = ['profile','favorites'] as const
type Page = typeof tabs[number] | typeof quick[number] | typeof personal[number] | 'sample' | 'me' | 'pathways'
const url = (id: Page) => id === 'home' ? '/' : id === 'compare' ? '/market?view=compare' : id === 'courses' ? '/planner' : '/' + id

function Tiles({ pages, close }: { pages: readonly Page[]; close?: () => void }) {
  const { t } = useLanguage()
  const { pathname, search, hash } = useLocation()
  return <div className="pocket-tiles">{pages.map(id => {
    const params = new URLSearchParams(search)
    if (id === 'compare' && pathname === '/market') params.set('view', 'compare')
    const to = id === 'compare' && pathname === '/market' ? '/market?' + params : url(id)
    return <Link key={id} to={to} replace={!!close} onClick={close ? event => closeOverlayLink(event, pathname + search + hash, to, close) : undefined} aria-label={t(`nav.${id}`)}>
      <span><Icon name={id} /></span>{t(`pocket.${id}`)}
    </Link>})}</div>
}

export function PocketNav({ publicOnly = false, myMenu }: { publicOnly?: boolean; myMenu: ReactNode }) {
  const { t, lang } = useLanguage()
  const { config } = useDataVersion()
  const { pathname, search, hash } = useLocation()
  const [open, setOpen] = useState(false)
  const pages: Page[] = [...tabs, ...quick, 'me']
  if (!publicOnly) {
    pages.push(...personal)
    if (config.mode !== 'published') pages.push('sample')
  }
  const page = pathname === '/pathways' ? 'pathways' : pathname === '/planner' ? undefined : pages.find(id => url(id) === pathname)
  const trends = pathname === '/trends'
  const digest = pathname === '/digest'
  const weekly = pathname === '/weekly'
  const courseMap = pathname === '/course-map'
  const planner = pathname === '/planner'
  const completed = pathname === '/courses'
  const selected = ['/trends','/compare','/digest'].includes(pathname) ? 'market' : page
  const specialTitle = weekly ? weeklyStrings[lang].pageTitle
    : trends ? t('nav.trends') : courseMap ? t('course.map') : digest ? t('digest.title') : pathname === '/account' ? t('my.accountSettings')
    : completed ? t('a3.profile.manageCourses')
    : pathname === '/me/email' ? t('my.email') : 'UTSC Navigator'
  const close = () => setOpen(false)
  useEffect(() => { setOpen(false) }, [pathname])
  return <>
    <header className="pocket-top" data-page={page ?? (weekly ? 'weekly' : trends ? 'trends' : courseMap ? 'course-map' : planner ? 'planner' : completed ? 'courses' : digest ? 'digest' : pathname === '/account' ? 'account' : pathname === '/me/email' ? 'email' : undefined)}>
      <button aria-label={t('app.primaryNav')} aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="menu" /></button>
      <Link to="/">{pathname === '/planner' ? t('plan.title') : page && page !== 'home' ? t(`nav.${page}`) : specialTitle}</Link>
    </header>
    <nav className="pocket-dock" aria-label={t('app.primaryNav')}>
      {tabs.map(id => <Link key={id} to={url(id)} aria-label={t(`nav.${id}`)}
        aria-current={selected === id ? (page === id ? 'page' : 'location') : undefined}>
        <Icon name={id} />{t(`pocket.${id}`)}
      </Link>)}
      {myMenu}
    </nav>
    {open && <Surface className="mobile-menu" title={t('app.primaryNav')} onDismiss={close}>
      <div className="pocket-body">
        {!publicOnly && <Link className="pocket-account" to="/account" replace onClick={event => closeOverlayLink(event, pathname + search + hash, "/account", close)}>
          <Icon name="me" />{t('nav.account')}<Icon name="next" /></Link>}
        <Tiles pages={pages} close={close} />
      </div>
    </Surface>}
  </>
}

export function PocketHome({ examples = false }: { examples?: boolean }) {
  const { t } = useLanguage()
  return <>
    <GuideStack examples={examples} />
    <nav className="pocket-shortcuts" aria-label={t('pocket.quick')}><Tiles pages={quick}/></nav>
  </>
}

export function PocketNotice({ note }: { note?: string }) {
  const { t } = useLanguage()
  return <details className="pocket-notice"><summary><Icon name="info" />{t('pocket.demo')}<Icon name="next" /></summary>
    <p>{note ?? t('app.syntheticBanner')}</p></details>
}
