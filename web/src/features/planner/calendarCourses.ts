import source from './calendarCourses.json?raw'
import { courseCredits, type PlannerCourse, type PlannerCourseRule } from './model'

/** Every course of the 2026–27 UTSC Academic Calendar except co-op preparation and
 * work terms (COP), copied on 2026-12-24. Rules hold only what a course list can
 * state; a condition that needs reading is a "calendar" check that shows the text.
 * The CSC, MAT and STA rules were also checked by hand. */
const data = JSON.parse(source) as {
  calendarYear: string
  courses: [id: string, title: string, breadth: number[], note: string, rule: PlannerCourseRule][]
}

export const RULES_CALENDAR_YEAR = data.calendarYear

export const CALENDAR_COURSES: readonly PlannerCourse[] = data.courses.map(([id, title, breadth, note]) => ({
  id,
  title,
  credits: courseCredits(id),
  sample: false,
  breadth,
  calendarYear: data.calendarYear,
  officialUrl: `https://utsc.calendar.utoronto.ca/course/${id.toLowerCase()}`,
  prerequisiteNote: note || null,
}))

export const CALENDAR_COURSE_RULES: Readonly<Record<string, PlannerCourseRule>> =
  Object.fromEntries(data.courses.map(([id, , , , rule]) => [id, rule]))
