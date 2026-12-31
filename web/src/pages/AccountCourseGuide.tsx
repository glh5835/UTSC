import { useAuth } from '../auth/AuthContext'
import { useProfile } from '../auth/useProfile'
import { CourseGuide } from '../features/planner/CourseGuide'

export function AccountCourseGuide() {
  const { phase: auth } = useAuth()
  const { phase: profile } = useProfile(auth.kind === 'signedIn' ? auth.user : null)
  return <CourseGuide completed={profile.kind === 'ready' ? profile.data.completed_course_ids : undefined} />
}
