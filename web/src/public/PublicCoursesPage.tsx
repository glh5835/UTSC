import { useResultMotion } from '../components/useResultMotion'
import { ReadMore } from '../components/Surface'
import { displayDate } from '../i18n/displayDate'
import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { usePageTitle } from '../usePageTitle'
import { useCourseCatalog } from '../features/profile/useCourseCatalog'
import { CourseSearch, useCourseSearch } from '../features/profile/CourseSearch'
import { DatasetStatePanels } from '../features/market/useMarketBundle'
import { useDataVersion } from '../data/DataVersionContext'
import { DemoCourses } from './DemoCourses'

/** Public browsing does not load identity, course completion or confirmations. */
export function PublicCoursesPage() {
  const { t } = useLanguage()
  usePageTitle(t('nav.courses'))
  const { config } = useDataVersion()
  return config.mode === 'demo' ? <DemoCourses /> : <BundleCourses synthetic={config.synthetic === true} />
}

function BundleCourses({ synthetic }: { synthetic: boolean }) {
  const { t, lang } = useLanguage()
  const catalog = useCourseCatalog()
  const failed = catalog.phase.phase === 'ok' && catalog.phase.bundle.manifest.run_status === 'failed'
  const bundle = catalog.phase.phase === 'ok' && !failed ? catalog.phase.bundle : null
  const { courses, query, update } = useCourseSearch(bundle)
  const results = useResultMotion<HTMLDivElement>(courses.length ? query : null)
  return (
    <>
      <h1>{t('nav.courses')}</h1>
      <Link className="button" to="/planner">{t('plan.title')} →</Link>
      <p className="lead">{t('public.courses.intro')}</p>
      {synthetic ? <p className="banner banner-warn" role="note">{t('a3.course.synthetic')}</p> : null}
      <p className="note">{t('a3.course.historical')}</p>
      <DatasetStatePanels phase={catalog.phase} onRetry={catalog.reload} />
      {failed && <p className="banner banner-error" role="alert">{t('market.failedRefusal')}</p>}
      {bundle && <CourseSearch query={query} update={update} count={courses.length} total={bundle.courses.length} />}
      {bundle && courses.length > 0 && <div ref={results} className="catalog-list">{courses.map(course => (
        <article className="panel a3-course catalog-card" key={course.course_id} aria-labelledby={`course-${course.course_id}`}>
          <div className="chip-list">
            {!course.course_id.includes('_') && <span className="chip">{course.course_id}</span>}
            <span className="chip chip-muted">{course.calendar_year}</span>
            {synthetic && <span className="chip chip-synthetic">SYNTHETIC</span>}
          </div>
          <h2 id={`course-${course.course_id}`}>{course.title}</h2>
          <ReadMore title={course.title} label={t('catalog.courseDetails')}>
            <h3>{t('a3.course.prereq')}</h3>
            <p>{course.prerequisite_note ?? t('a3.course.none')}</p>
            <h3>{t('a3.course.evidence')}</h3>
            <p className="user-text">{course.evidence_text}</p>
            <h3>{t('a3.course.candidateHeading')}</h3>
            <p className="note">{t('a3.course.candidateNote')}</p>
            {course.candidate_skill_ids.length === 0 ? <p>{t('a3.course.noCandidates')}</p> : (
              <ul className="chip-list">
                {course.candidate_skill_ids.map(id => (
                  <li className="chip" key={id}>{bundle.skills.find(skill => skill.skill_id === id)?.label ?? t('a3.profile.unknownSkill')}</li>
                ))}
              </ul>
            )}
            <p className="note">{t('a3.course.verified')} <time dateTime={course.verified_at}>{displayDate(course.verified_at, lang)}</time></p>
          </ReadMore>
          <div className="account-actions"><a href={course.official_url} target="_blank" rel="noreferrer">{t('a3.course.official')}</a></div>
        </article>
      ))}</div>}
    </>
  )
}
