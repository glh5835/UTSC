import { useResultMotion } from '../../components/useResultMotion'
import { ReadMore, Surface } from '../../components/Surface'
import { displayDate } from '../../i18n/displayDate'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { useAuth } from '../../auth/AuthContext'
import { useProfile } from '../../auth/useProfile'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import type { Course, Skill } from '../../data/types'
import { useDataVersion } from '../../data/DataVersionContext'
import { CourseTabs } from '../planner/CourseTabs'
import { useCourseCatalog } from './useCourseCatalog'
import { CourseSearch, useCourseSearch } from './CourseSearch'
import { DatasetStatePanels } from '../market/useMarketBundle'
import { usePersonalSkills } from './usePersonalSkills'

function skillName(skillId: string, skills: readonly Skill[]) {
  return skills.find((skill) => skill.skill_id === skillId)?.label
}

export function CoursesPage() {
  const { t } = useLanguage()
  usePageTitle(t('nav.courses'))
  const auth = useAuth()
  const catalog = useCourseCatalog()
  const user = auth.phase.kind === 'signedIn' ? auth.phase.user : null
  const authNotice =
    auth.phase.kind === 'unconfigured'
      ? t('a3.course.unconfigured')
      : auth.phase.kind === 'signedOut'
        ? t('a3.course.signInHint')
        : null
  return (
    <CoursesPageContent
      key={user?.id ?? auth.phase.kind}
      user={user}
      catalog={catalog}
      authNotice={authNotice}
      showSignIn={auth.phase.kind === 'signedOut'}
    />
  )
}

/** Entire form/action state is keyed by live account (never by language), so
 * switching accounts unmounts the old instance before stale responses can
 * write a notice, error or busy flag into the new account's view. */
function CoursesPageContent({
  user,
  catalog,
  authNotice,
  showSignIn,
}: {
  user: User | null
  catalog: ReturnType<typeof useCourseCatalog>
  authNotice: string | null
  showSignIn: boolean
}) {
  const { t } = useLanguage()
  const profile = useProfile(user)
  const { config } = useDataVersion()
  const personal = usePersonalSkills(user?.id ?? null)
  const [selected, setSelected] = useState<Record<string, string[]>>({})
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null)
  const [busyCourse, setBusyCourse] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const failed = catalog.phase.phase === 'ok' && catalog.phase.bundle.manifest.run_status === 'failed'
  const bundle = catalog.phase.phase === 'ok' && !failed ? catalog.phase.bundle : null
  const { courses, query, update } = useCourseSearch(bundle)
  const results = useResultMotion<HTMLDivElement>(courses.length ? query : null)
  const completedCourses = profile.phase.kind === 'ready' ? profile.phase.data.completed_course_ids : []
  const confirmedSkills = personal.phase.kind === 'ready' ? personal.phase.data.skills : []

  function courseSourcedCount(courseId: string): number {
    return confirmedSkills.filter(
      (skill) => skill.source === 'course' && skill.source_id === courseId,
    ).length
  }

  async function saveCourseCompletion(courseId: string, complete: boolean) {
    if (!user || profile.phase.kind !== 'ready') return
    setBusyCourse(courseId)
    setError('')
    const nextIds = complete
      ? [...new Set([...completedCourses, courseId])]
      : completedCourses.filter((id) => id !== courseId)
    const result = await profile.save({ completed_course_ids: nextIds })
    if ('staleOwner' in result && result.staleOwner) return
    setBusyCourse(null)
    if (!result.ok) {
      setError(t('a3.course.saveError'))
      return
    }
    setPendingRemoval(null)
    setNotice(complete ? t('a3.course.marked') : t('a3.course.removed'))
    // A withdrawal trigger may have removed course-sourced confirmations.
    personal.reload()
  }

  function chooseRemoval(courseId: string) {
    if (courseSourcedCount(courseId) === 0) {
      void saveCourseCompletion(courseId, false)
    } else {
      setPendingRemoval(courseId)
      setNotice('')
      setError('')
    }
  }

  function toggleCandidate(courseId: string, skillId: string) {
    setSelected((current) => {
      const values = current[courseId] ?? []
      return {
        ...current,
        [courseId]: values.includes(skillId)
          ? values.filter((value) => value !== skillId)
          : [...values, skillId],
      }
    })
  }

  async function confirmCourseCandidates(courseId: string) {
    if (!user || profile.phase.kind !== 'ready' || !completedCourses.includes(courseId)) return
    const choices = selected[courseId] ?? []
    if (choices.length === 0) return
    setBusyCourse(courseId)
    setError('')
    for (const skillId of choices) {
      const result = await personal.confirmSkill({ skillId, source: 'course', sourceId: courseId })
      if (result.staleOwner) return
      if (!result.ok) {
        setBusyCourse(null)
        setError(result.refreshFailed ? t('a3.profile.refreshWarning') : t('a3.course.saveError'))
        return
      }
    }
    setBusyCourse(null)
    setSelected((current) => ({ ...current, [courseId]: [] }))
    setNotice(t('a3.profile.skillConfirmed'))
  }

  return (
    <>
      <CourseTabs />
      <h1>{t('nav.courses')}</h1>
      <p className="lead">{t('a3.course.intro')}</p>
      <p className="banner banner-warn" role="note">
        {t(config.mode === 'demo'
          ? 'a3.course.synthetic'
          : config.mode === 'integration'
            ? 'a3.course.integration'
            : 'a3.course.published')}
      </p>
      <p className="note">{t('a3.course.historical')}</p>

      {authNotice ? (
        <section className="panel" aria-live="polite">
          <p>{authNotice}</p>
          {showSignIn ? <Link to="/account">{t('a3.course.signIn')}</Link> : null}
        </section>
      ) : null}

      {notice ? <p className="state state-ok" role="status">{notice}</p> : null}
      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}

      {user && profile.phase.kind === 'error' ? (
        <p className="banner banner-error" role="alert">
          {t('account.profileLoadFailed')}
        </p>
      ) : null}

      <DatasetStatePanels phase={catalog.phase} onRetry={catalog.reload} />
      {failed && <p className="banner banner-error" role="alert">{t('market.failedRefusal')}</p>}

      {bundle && <CourseSearch query={query} update={update} count={courses.length} total={bundle.courses.length} />}
      {bundle && courses.length > 0 ? (
          <div ref={results} className="catalog-list">
            {courses.map((course) => (
              <CourseCard
                key={course.course_id}
                course={course}
                skills={bundle.skills}
                signedIn={Boolean(user)}
                profileLoading={Boolean(user) && profile.phase.kind === 'loading'}
                profileReady={!user || profile.phase.kind === 'ready'}
                completed={completedCourses.includes(course.course_id)}
                candidates={selected[course.course_id] ?? []}
                confirmedSkills={confirmedSkills}
                error={error}
                pendingRemoval={pendingRemoval === course.course_id}
                busy={busyCourse === course.course_id}
                onToggle={toggleCandidate}
                onMark={() => void saveCourseCompletion(course.course_id, true)}
                onRemove={() => chooseRemoval(course.course_id)}
                onConfirmRemoval={() => void saveCourseCompletion(course.course_id, false)}
                onCancelRemoval={() => setPendingRemoval(null)}
                onConfirmCandidates={() => void confirmCourseCandidates(course.course_id)}
              />
            ))}
          </div>
      ) : null}
    </>
  )
}

function CourseCard({
  course,
  skills,
  signedIn,
  profileLoading,
  profileReady,
  completed,
  candidates,
  confirmedSkills,
  pendingRemoval,
  error,
  busy,
  onToggle,
  onMark,
  onRemove,
  onConfirmRemoval,
  onCancelRemoval,
  onConfirmCandidates,
}: {
  course: Course
  skills: readonly Skill[]
  signedIn: boolean
  profileLoading: boolean
  profileReady: boolean
  completed: boolean
  candidates: string[]
  confirmedSkills: readonly { skill_id: string; source: string; source_id: string | null }[]
  pendingRemoval: boolean
  error: string
  busy: boolean
  onToggle: (courseId: string, skillId: string) => void
  onMark: () => void
  onRemove: () => void
  onConfirmRemoval: () => void
  onCancelRemoval: () => void
  onConfirmCandidates: () => void
}) {
  const { t, lang } = useLanguage()
  const { config } = useDataVersion()
  const sourcedCount = confirmedSkills.filter(
    (skill) => skill.source === 'course' && skill.source_id === course.course_id,
  ).length
  return (
    <article className="panel a3-course catalog-card" aria-labelledby={`course-${course.course_id}`}>
      <div className="chip-list">
        {!course.course_id.includes('_') && <span className="chip">{course.course_id}</span>}
        <span className="chip chip-muted">{course.calendar_year}</span>
        {config.mode === 'demo' && <span className="chip chip-synthetic">SYNTHETIC</span>}
      </div>
      <h2 id={`course-${course.course_id}`}>{course.title}</h2>
      <p>
        <a href={course.official_url} target="_blank" rel="noreferrer">{t('a3.course.official')}</a>
      </p>
      <ReadMore title={course.title} label={t('catalog.courseDetails')}>
        <h3>{t('a3.course.prereq')}</h3>
        <p>{course.prerequisite_note ?? t('a3.course.none')}</p>
        <h3>{t('a3.course.evidence')}</h3>
        <p className="user-text">{course.evidence_text}</p>
        <p className="note">{t('a3.course.verified')} <time dateTime={course.verified_at}>{displayDate(course.verified_at, lang)}</time></p>
      </ReadMore>
      <section aria-labelledby={`course-candidates-${course.course_id}`}>
        <h3 id={`course-candidates-${course.course_id}`}>{t('a3.course.candidateHeading')}</h3>
        <p className="note">{t('a3.course.candidateNote')}</p>
        {course.candidate_skill_ids.length === 0 ? <p>{t('a3.course.noCandidates')}</p> : (
          <div className="market-option-row">
            {course.candidate_skill_ids.map((skillId) => {
              const already = confirmedSkills.some(
                (skill) => skill.source === 'course' && skill.source_id === course.course_id && skill.skill_id === skillId,
              )
              return (
                <label className="market-option" key={skillId}>
                  <input
                    type="checkbox"
                    checked={already || candidates.includes(skillId)}
                    disabled={!completed || already || busy}
                    onChange={() => onToggle(course.course_id, skillId)}
                  />
                  <span>
                    {skillName(skillId, skills) ?? t('a3.profile.unknownSkill')}
                    {already ? <><br /><span className="muted">{t('a3.course.alreadyConfirmed')}</span></> : null}
                  </span>
                </label>
              )
            })}
          </div>
        )}
        {signedIn && course.candidate_skill_ids.length > 0 ? (
          <button
            type="button"
            disabled={!profileReady || !completed || busy || candidates.length === 0}
            onClick={onConfirmCandidates}
          >
            {t('a3.course.confirmSelected')}
          </button>
        ) : null}
      </section>
      {signedIn ? (
        <div className="account-actions">
          {profileLoading ? <span className="state">{t('a3.course.loadingProfile')}</span> : completed ? (
            <>
              <span className="chip chip-active-all">{t('a3.course.completed')}</span>
              <button type="button" className="link-button" onClick={onRemove} disabled={busy || !profileReady}>
                  {t('a3.course.remove')}
                </button>
            </>
          ) : (
            <button type="button" onClick={onMark} disabled={busy || !profileReady}>
              {t('a3.course.markCompleted')}
            </button>
          )}
        </div>
      ) : null}
      {pendingRemoval ? (
        <Surface kind="confirm" title={t('a3.course.remove')} subtitle={course.title} dismissible={!busy}
          onDismiss={onCancelRemoval} footer={<div className="account-actions">
            <button type="button" onClick={onCancelRemoval} disabled={busy}>{t('a3.common.cancel')}</button>
            <button type="button" className="danger" onClick={onConfirmRemoval} disabled={busy}>{t('a3.course.confirmRemove')}</button>
          </div>}>
          <p>{t('a3.course.removeWarning', { count: sourcedCount })}</p>
          {error && <p role="alert" className="banner banner-error">{error}</p>}
        </Surface>
      ) : null}
    </article>
  )
}
