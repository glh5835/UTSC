import { useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Icon } from '../components/Pocket'
import { LanguageToggle } from '../components/LanguageToggle'
import { useLanguage } from '../i18n/LanguageContext'
import { usePageTitle } from '../usePageTitle'

const sections = [
  { path: '/profile', label: 'nav.profile', detail: 'my.profileDetail', icon: 'profile', public: false },
  { path: '/courses', label: 'nav.courses', detail: 'my.coursesDetail', icon: 'courses', public: true },
  { path: '/planner', label: 'plan.title', detail: 'plan.detail', icon: 'courses', public: true },
  { path: '/pathways', label: 'nav.pathways', detail: 'my.pathwaysDetail', icon: 'pathways', public: true },
  { path: '/favorites', label: 'nav.favorites', detail: 'my.favoritesDetail', icon: 'favorites', public: false },
  { path: '/account', label: 'my.accountSettings', detail: 'my.accountDetail', icon: 'me', public: false },
  { path: '/me/email', label: 'my.email', detail: 'my.emailDetail', icon: 'mail', public: true },
] as const

type SpaceSection = typeof sections[number]
const visibleSections = (publicOnly: boolean) => sections.filter(section => !publicOnly || section.public)

function SpaceNav({ publicOnly, onNavigate }: { publicOnly: boolean; onNavigate?: () => void }) {
  const { t } = useLanguage()
  return (
    <nav className="my-space-nav" aria-label={t('my.sections')}>
      <NavLink to="/me" end onClick={onNavigate}>{t('my.overview')}</NavLink>
      {visibleSections(publicOnly).map(section => (
        <NavLink key={section.path} to={section.path} end onClick={onNavigate}>{t(section.label)}</NavLink>
      ))}
    </nav>
  )
}

export function MySpaceLayout({ publicOnly = false }: { publicOnly?: boolean }) {
  const { t } = useLanguage()
  const { pathname } = useLocation()
  const previous = useRef(pathname)
  const content = useRef<HTMLDivElement>(null)
  const overview = pathname === '/me' || pathname === '/me/'

  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    content.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className={overview ? 'my-space-layout' : 'my-space-layout my-space-subpage'}>
      {!overview && <>
        <Link className="my-space-back" to="/me">{t('my.back')}</Link>
        <div className="my-space-sidebar"><SpaceNav publicOnly={publicOnly} /></div>
      </>}
      <div className="my-space-content" ref={content} tabIndex={-1}><Outlet /></div>
    </div>
  )
}

function SectionCard({ section, publicOnly }: { section: SpaceSection; publicOnly: boolean }) {
  const { t } = useLanguage()
  const detail = publicOnly && section.path === '/courses' ? 'my.publicCourses'
    : publicOnly && section.path === '/pathways' ? 'my.publicPathways'
      : section.detail
  return (
    <li>
      <Link className="my-space-card" to={section.path}>
        <span className="my-space-icon"><Icon name={section.icon} /></span>
        <span>
          <strong>{t(section.label)}</strong>
          <span className="my-space-card-detail">{t(detail)}</span>
        </span>
        <Icon name="next" />
      </Link>
    </li>
  )
}

export function MySpace({ publicOnly = false, accountSummary }: { publicOnly?: boolean; accountSummary?: ReactNode }) {
  const { t } = useLanguage()
  usePageTitle(t('nav.me'))
  return <>
    <h1>{t('nav.me')}</h1>
    {publicOnly ? <p className="note">{t('my.publicPreview')}</p> : accountSummary}
    <ul className="my-space-grid" aria-label={t('my.sections')}>
      {visibleSections(publicOnly).map(section => <SectionCard key={section.path} section={section} publicOnly={publicOnly} />)}
    </ul>
    <section className="panel my-space-language">
      <h2>{t('app.languageSwitch')}</h2>
      <LanguageToggle />
    </section>
  </>
}

export function MyMenu({ publicOnly = false }: { publicOnly?: boolean }) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const { pathname } = useLocation()
  const inSpace = pathname === '/me' || pathname === '/weekly' || visibleSections(publicOnly).some(section => section.path === pathname)
  return <>
    <button type="button" className="my-menu" aria-haspopup="dialog" aria-current={inSpace ? 'location' : undefined}
      onClick={() => dialog.current?.showModal()}>{t('nav.me')}</button>
    <dialog ref={dialog} className="personal-dialog" aria-labelledby="menu-title">
      <header><h2 id="menu-title">{t('nav.me')}</h2>
        <button type="button" aria-label={t('menu.close')} onClick={() => dialog.current?.close()}>×</button></header>
      <SpaceNav publicOnly={publicOnly} onNavigate={() => dialog.current?.close()} />
      <section className="panel my-space-language"><h3>{t('app.languageSwitch')}</h3><LanguageToggle /></section>
    </dialog>
  </>
}
