import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { MouseEventHandler } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import './courseGuide.css'

const suitePaths = ['/courses', '/planner', '/course-map', '/pathways'] as const
export function isCourseSuitePath(pathname: string) {
  return suitePaths.some(path => pathname === path || pathname === path + '/')
}

/** The global shortcut is not a second active primary group: My owns these pages. */
export function CourseSuiteNavLink({ shortcut = false, onClick, replace = false }: {
  shortcut?: boolean; onClick?: MouseEventHandler<HTMLAnchorElement>; replace?: boolean
}) {
  const { t } = useLanguage()
  const { pathname } = useLocation()
  const planner = pathname === '/planner' || pathname === '/planner/'
  const active = isCourseSuitePath(pathname)
  return <Link to="/planner" replace={replace} onClick={onClick} className={!shortcut && active ? 'active' : undefined}
    aria-current={shortcut ? undefined : planner ? 'page' : active ? 'location' : undefined}>{t('nav.courses')}</Link>
}

/** A single persistent navigation shell; no extra animated scroll container. */
export function CourseSuiteLayout() {
  const { t } = useLanguage()
  return <>
    <div className="course-suite-nav">
      <nav className="course-tabs" aria-label={t('course.sections')}>
        <NavLink to="/planner" end>{t('plan.title')}</NavLink>
        <NavLink to="/course-map" end>{t('course.map')}</NavLink>
        <NavLink to="/pathways" end>{t('nav.pathways')}</NavLink>
      </nav>
    </div>
    <Outlet />
  </>
}
