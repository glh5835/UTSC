import { NavLink } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import './courseGuide.css'

/** The three views of the course section. */
export function CourseTabs() {
  const { t } = useLanguage()
  return <nav className="course-tabs" aria-label={t('course.sections')}>
    <NavLink to="/planner">{t('plan.title')}</NavLink>
    <NavLink to="/course-map">{t('course.map')}</NavLink>
    <NavLink to="/courses">{t('nav.courses')}</NavLink>
  </nav>
}
