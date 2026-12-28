import { Surface } from '../components/Surface'
import { closeOverlayLink } from '../components/overlayNavigation'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Icon } from '../components/Pocket'
import { CourseSuiteNavLink, isCourseSuitePath } from '../features/planner/CourseTabs'
import { ThemeOptions, useTheme } from '../components/Appearance'
import { LanguageToggle, languageNames } from '../components/LanguageToggle'
import { htmlLangFor } from '../i18n/lang'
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
  const { pathname, search, hash } = useLocation()
  return (
    <nav className="my-space-nav" aria-label={t('my.sections')}>
      <NavLink to="/me" end replace={!!onNavigate} onClick={onNavigate ? event => closeOverlayLink(event, pathname + search + hash, "/me", onNavigate) : undefined}>{t('my.overview')}</NavLink>
      {visibleSections(publicOnly).filter(section => !isCourseSuitePath(section.path) || section.path === '/courses').map(section => (
        section.path === '/courses' ? <CourseSuiteNavLink key={section.path} replace={!!onNavigate}
          onClick={onNavigate ? event => closeOverlayLink(event, pathname + search + hash, section.path, onNavigate) : undefined} /> :
        <NavLink key={section.path} to={section.path} end replace={!!onNavigate} onClick={onNavigate ? event => closeOverlayLink(event, pathname + search + hash, section.path, onNavigate) : undefined}>{t(section.label)}</NavLink>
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
    if (!document.querySelector('dialog[open]')) {
      const target = isCourseSuitePath(pathname) && window.matchMedia('(min-width: 821px)').matches
        ? document.getElementById('main-content') : content.current
      target?.focus({ preventScroll: true })
    }
  }, [pathname])

  return (
    <div className={overview ? 'my-space-layout' : `my-space-layout my-space-subpage${isCourseSuitePath(pathname) ? ' my-course-suite' : ''}`}>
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
    : publicOnly && section.path === '/pathways' ? 'my.publicPathways' : section.detail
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
  const [setting, setSetting] = useState<Setting | null>(null)
  usePageTitle(t('nav.me'))
  return <>
    <h1>{t('nav.me')}</h1>
    {publicOnly ? <p className="note">{t('my.publicPreview')}</p> : accountSummary}
    <SettingsRows onSelect={setSetting} />
    {setting && <MyPanel publicOnly={publicOnly} initial={setting} close={() => setSetting(null)} />}
    <ul className="my-space-grid" aria-label={t('my.sections')}>
      {visibleSections(publicOnly).map(section => <SectionCard key={section.path} section={section} publicOnly={publicOnly} />)}
    </ul>
  </>
}

type Setting = 'system' | 'language'

function SettingsRows({ onSelect }: { onSelect: (setting: Setting) => void }) {
  const { t, lang } = useLanguage()
  const { preference } = useTheme()
  return <div className="settings-rows">
    <button type="button" data-setting="system" onClick={() => onSelect('system')}>
      <span className="my-space-icon"><Icon name="settings" /></span>
      <strong>{t('my.systemSettings')}</strong>
      <span className="settings-value">{t(`my.theme.${preference}`)}</span>
      <Icon name="next" />
    </button>
    <button type="button" data-setting="language" onClick={() => onSelect('language')}>
      <span className="my-space-icon"><Icon name="globe" /></span>
      <strong>{t('my.languageSettings')}</strong>
      <span className="settings-value" lang={htmlLangFor(lang)}>{languageNames[lang]}</span>
      <Icon name="next" />
    </button>
  </div>
}

// Keep the editor and any unsaved fields mounted while changing preferences.
function MyPanel({ publicOnly, initial = null, close }: {
  publicOnly: boolean; initial?: Setting | null; close: () => void
}) {
  const { t } = useLanguage()
  const [setting, setSetting] = useState(initial)
  const previous = useRef(initial)
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (setting === previous.current) return
    const target = setting ? 'input:checked' : `[data-setting="${previous.current}"]`
    previous.current = setting
    body.current?.querySelector<HTMLElement>(target)?.focus()
  }, [setting])
  const title = setting === 'system' ? t('my.systemSettings') : setting === 'language' ? t('my.languageSettings') : t('nav.me')
  return <Surface title={title} className="my-panel" onDismiss={close}
    onBack={setting && !initial ? () => setSetting(null) : undefined}>
    <div ref={body}>
      {setting === 'system' ? <ThemeOptions /> : setting === 'language' ? <LanguageToggle /> : <>
        <SettingsRows onSelect={setSetting} />
        <SpaceNav publicOnly={publicOnly} onNavigate={close} />
      </>}
    </div>
  </Surface>
}

export function MyMenu({ publicOnly = false, compact = false }: { publicOnly?: boolean; compact?: boolean }) {
  const { t } = useLanguage()
  const { pathname } = useLocation()
  const overview = pathname === '/me' || pathname === '/me/'
  const inSpace = pathname === '/weekly' || (isCourseSuitePath(pathname) ? compact : visibleSections(publicOnly).some(section => section.path === pathname))
  return <Link to="/me" className="my-menu" aria-label={t('nav.me')}
    aria-current={overview ? 'page' : inSpace ? 'location' : undefined}>
    {compact ? <><Icon name="me" />{t('pocket.me')}</> : t('nav.me')}
  </Link>
}
