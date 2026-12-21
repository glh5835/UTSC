import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { useDataVersion } from '../data/DataVersionContext'
import { LanguageToggle } from './LanguageToggle'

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
  sample: 'M3 4h18v16H3zM3 10h18m-18 5h18M9 10v10',
  menu: 'M4 6h16M4 12h16M4 18h16',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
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

const tabs = ['home','market','resources','opportunities','me'] as const
const quick = ['trends','compare','courses','pathways'] as const
const personal = ['profile','favorites'] as const
type Page = typeof tabs[number] | typeof quick[number] | typeof personal[number] | 'sample'
const url = (id: Page) => id === 'home' ? '/' : '/' + id

function Tiles({ pages, close }: { pages: readonly Page[]; close?: () => void }) {
  const { t } = useLanguage()
  return <div className="pocket-tiles">{pages.map(id =>
    <Link key={id} to={url(id)} onClick={close} aria-label={t(`nav.${id}`)}>
      <span><Icon name={id} /></span>{t(`pocket.${id}`)}
    </Link>)}</div>
}

export function PocketNav({ publicOnly = false }: { publicOnly?: boolean }) {
  const { t } = useLanguage()
  const { config } = useDataVersion()
  const { pathname } = useLocation()
  const sheet = useRef<HTMLDialogElement>(null)
  const start = useRef(0)
  const [expanded, setExpanded] = useState(false)
  const [language, setLanguage] = useState(false)
  const pages: Page[] = [...tabs.slice(0,4), ...quick, 'me']
  if (!publicOnly) {
    pages.push(...personal)
    if (config.mode !== 'published') pages.push('sample')
  }
  const page = pages.find(id => url(id) === pathname)
  const selected = ['/trends','/compare'].includes(pathname) ? 'market'
    : ['/account','/courses','/profile','/favorites','/pathways'].includes(pathname) ? 'me' : page
  const close = () => sheet.current?.close()
  function open(lang: boolean) {
    setLanguage(lang)
    setExpanded(false)
    sheet.current?.showModal()
  }
  useEffect(() => {
    if (sheet.current?.open) close()
    window.scrollTo(0, 0)
  }, [pathname])
  return <>
    <header className="pocket-top" data-page={page ?? (pathname === '/account' ? 'account' : undefined)}>
      <button aria-label={t('app.primaryNav')} aria-haspopup="dialog" onClick={() => open(false)}><Icon name="menu" /></button>
      <Link to="/">{page && page !== 'home' ? t(`nav.${page}`) : pathname === '/account' ? t('nav.account') : 'UTSC Navigator'}</Link>
      <button aria-label={t('app.languageSwitch')} aria-haspopup="dialog" onClick={() => open(true)}><Icon name="globe" /></button>
    </header>
    <nav className="pocket-dock" aria-label={t('app.primaryNav')}>
      {tabs.map(id => <Link key={id} to={url(id)} aria-label={t(`nav.${id}`)}
        aria-current={selected === id ? (page === id ? 'page' : 'location') : undefined}>
        <Icon name={id} />{t(`pocket.${id}`)}
      </Link>)}
    </nav>
    <dialog ref={sheet} className="pocket-sheet" aria-labelledby="pocket-heading"
      onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div className="pocket-body">
        <div className="pocket-grip" onPointerDown={e => {
          start.current = e.clientY
          e.currentTarget.setPointerCapture(e.pointerId)
        }} onPointerUp={e => {
          const delta = e.clientY - start.current
          if (delta > 42) expanded ? setExpanded(false) : close()
          if (delta < -35 && !language) setExpanded(true)
        }} />
        <header><h2 id="pocket-heading">{t(language ? 'app.languageSwitch' : 'app.primaryNav')}</h2>
          <button aria-label={t('menu.close')} onClick={close}><Icon name="close" /></button>
        </header>
        {language ? <LanguageToggle /> : <>
          {!publicOnly && <Link className="pocket-account" to="/account" onClick={close}>
            <Icon name="me" />{t('nav.account')}<Icon name="next" /></Link>}
          <Tiles pages={expanded ? pages : pages.slice(0,8)} close={close} />
          <button className="pocket-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {t(expanded ? 'pocket.less' : 'pocket.more')}<Icon name="next" />
          </button>
          {expanded && <LanguageToggle />}
        </>}
      </div>
    </dialog>
  </>
}

export function PocketHome({ search }: { search: React.ReactNode }) {
  const { t } = useLanguage()
  return <>
    <section className="pocket-hero">
      <svg className="pocket-plane" viewBox="0 0 180 112" aria-hidden="true">
        <path d="M0 99C72 107 88 64 59 65S65 121 127 52" stroke="#bfe6ff" fill="none" strokeWidth="1.6" strokeDasharray="5 5"/>
        <path fill="#e2f3ff" d="M76 42 166 9 115 53Z"/>
        <path fill="#87baff" d="M115 53 166 9 119 76Z"/>
        <path fill="#3776d6" d="M119 76 126 54 141 59Z"/>
        <path fill="white" d="M126 54 166 9 152 69Z"/>
        <path fill="#ffda75" d="m67 17 2 7 7 2-7 2-2 7-2-7-7-2 7-2zM162 79l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>
      </svg>
      <h1>UTSC</h1><p>{t('pocket.brand')}</p>
      {search}
    </section>
    <nav className="pocket-shortcuts" aria-label={t('pocket.quick')}><Tiles pages={quick}/></nav>
  </>
}

export function PocketNotice() {
  const { t } = useLanguage()
  return <details className="pocket-notice"><summary><Icon name="info" />{t('pocket.demo')}<Icon name="next" /></summary>
    <p>{t('app.syntheticBanner')}</p></details>
}

export function PocketSpace({ publicOnly }: { publicOnly: boolean }) {
  const { t } = useLanguage()
  const items = publicOnly ? quick : [...personal, 'courses', 'pathways'] as const
  return <div className="pocket-space">
    <h1>{t('nav.me')}</h1>
    {!publicOnly && <Link className="pocket-account" to="/account"><Icon name="me" />{t('nav.account')}<Icon name="next" /></Link>}
    <section className="panel"><h2>{t('pocket.quick')}</h2><Tiles pages={items} /></section>
    <section className="panel"><h2>{t('pocket.explore')}</h2>
      {(['market','resources','opportunities'] as const).map(id =>
        <Link key={id} className="pocket-list" to={url(id)}><span><Icon name={id} /></span>{t(`nav.${id}`)}<Icon name="next"/></Link>)}
    </section>
    <section className="panel"><h2>{t('app.languageSwitch')}</h2><LanguageToggle /></section>
  </div>
}
