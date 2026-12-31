import { canonicalCourseCode, type PlannerCourseRule } from './model'

/** Required courses and pick lists of each program, copied from the 2026–27 UTSC
 * Academic Calendar on 2026-12-26. Writing courses, open electives ("any C- or
 * D-level course") and courses at other campuses are not on the maps. */
export interface ProgramMap {
  id: string
  /** Program names stay as the calendar prints them. */
  name: string
  subject: 'STA' | 'CSC' | 'MAT'
  url: string
  required: readonly string[]
  /** `credits` counts what must be taken from `courses`. */
  choices: readonly { credits: number; courses: readonly string[] }[]
}

const ids = (codes: string) => codes.split(' ').map(code => canonicalCourseCode(code)!)
const choice = (credits: number, codes: string) => ({ credits, courses: ids(codes) })
const section = (name: string) => `https://utsc.calendar.utoronto.ca/section/${name}`

const STATS_CORE = 'CSCA08 CSCA67 MATA22 MATA31 MATA37 MATB24 MATB41 MATB61 STAB52 STAB57 CSCC37 STAC62 STAC67 STAD37 '
const CS_CORE = 'CSCA08 CSCA48 CSCA67 MATA22 MATA31 MATA37 CSCB07 CSCB09 CSCB36 CSCB58 CSCB63 MATB24 STAB52 CSCC43 CSCC69 CSCC73 '

export const PROGRAM_MAPS: readonly ProgramMap[] = [
  {
    id: 'stats-ml-ds', subject: 'STA', url: section('Statistics'),
    name: 'Specialist in Statistics – Statistical Machine Learning and Data Science',
    required: ids(STATS_CORE + 'CSCA48 CSCB07 CSCB36 CSCB63 CSCC11 STAC58'),
    choices: [choice(.5, 'STAA57 CSCB20'), choice(.5, 'STAD68 STAD78')],
  },
  {
    id: 'stats-finance', subject: 'STA', url: section('Statistics'),
    name: 'Specialist in Statistics – Quantitative Finance',
    required: ids(STATS_CORE + 'MGEA02 STAB40 STAB41 MATB42 MATB44 MATC46 STAC70 STAD57 STAD70'),
    choices: [choice(1, 'CSCC11 MATC37 STAC51 STAC58 STAC63 STAD68 STAD92 STAD93 STAD94 STAD95')],
  },
  {
    id: 'stats-science', subject: 'STA', url: section('Statistics'),
    name: 'Specialist in Statistics – Statistical Science',
    required: ids(STATS_CORE + 'STAA57 MATB42 MATB44 STAC33 STAC50 STAC51 STAC58 STAC63 STAD57'),
    choices: [choice(1, 'CSCC11 MATC34 MATC37 STAD68 STAD78 STAD80 STAD92 STAD93 STAD94 STAD95')],
  },
  {
    id: 'stats-major', subject: 'STA', url: section('Statistics'),
    name: 'Major in Statistics',
    required: ids('MATB41 MATB42 STAB57 STAC67'),
    choices: [
      choice(.5, 'MATA22 MATA23'), choice(.5, 'CSCA08 CSCA20'), choice(.5, 'MATA30 MATA31'),
      choice(.5, 'MATA36 MATA37'), choice(.5, 'MATB23 MATB24'), choice(.5, 'STAB52 STAB53'),
    ],
  },
  {
    id: 'cs-ai', subject: 'CSC', url: section('Computer-Science'),
    name: 'Specialist in Computer Science – Artificial Intelligence and Machine Learning',
    required: ids(CS_CORE + 'CSCC11 CSCC37 CSCC63 CSCD84 MATB41 STAB57'),
    choices: [
      choice(.5, 'CSCD03 PHLB18'),
      choice(.5, 'CSCC10 CSCC46 CSCC85 CSCD18 CSCD25 CSCD43 CSCD71'),
      choice(.5, 'STAC58 STAC62 STAC67 STAD68 STAD78 STAD80'),
    ],
  },
  {
    id: 'cs-software', subject: 'CSC', url: section('Computer-Science'),
    name: 'Specialist in Computer Science – Software Engineering',
    required: ids(CS_CORE + 'CSCD03 CSCC01 CSCC24 CSCC37 CSCC63 CSCD01 MATB41'),
    choices: [choice(1.5, 'CSCC09 CSCC10 CSCC11 CSCC46 CSCC85 CSCD18 CSCD25 CSCD27 CSCD43 CSCD58 CSCD70 CSCD84')],
  },
  {
    id: 'cs-comprehensive', subject: 'CSC', url: section('Computer-Science'),
    name: 'Specialist in Computer Science – Comprehensive',
    required: ids(CS_CORE + 'CSCD03 CSCC24 CSCC37 CSCC63 CSCD37 MATB41'),
    choices: [
      choice(1, 'CSCC01 CSCC09 CSCC10 CSCC11 CSCC46 CSCC85 CSCD01 CSCD18 CSCD25 CSCD27 CSCD43 CSCD58 CSCD70 CSCD84'),
      choice(.5, 'MATC09 MATC32 MATC44 MATD16'),
    ],
  },
  {
    id: 'cs-major', subject: 'CSC', url: section('Computer-Science'),
    name: 'Major in Computer Science',
    required: ids('CSCA08 CSCA48 CSCA67 MATA22 MATA31 MATA37 CSCB07 CSCB09 CSCB36 CSCB58 CSCB63 CSCC37'),
    choices: [choice(.5, 'MATB24 STAB52'), choice(.5, 'CSCC63 CSCC73')],
  },
  {
    id: 'math-specialist', subject: 'MAT', url: section('Mathematics'),
    name: 'Specialist in Mathematics – Comprehensive',
    required: ids('CSCA08 CSCA67 MATA22 MATA31 MATA37 MATB24 MATB41 MATB42 MATB43 MATB44 STAB52 STAB57 MATC01 MATC34'),
    choices: [
      choice(1.5, 'MATC37 MATC46 MATD01 MATD35'),
      choice(1, 'MATC15 MATC27 MATC63 MATD02 MATD34'),
      choice(1, 'CSCC37 CSCC63 CSCC73 MATC09 MATC32 MATC44 MATD16 MATD44'),
    ],
  },
  {
    id: 'math-major', subject: 'MAT', url: section('Mathematics'),
    name: 'Major in Mathematics',
    required: ids('CSCA08 CSCA67 MATA22 MATA31 MATA37 MATB24 MATB41 MATB42 MATB44 STAB52'),
    choices: [
      choice(.5, 'MATC01 MATC15'),
      choice(1, 'MATB43 MATC27 MATC34 MATC46 MATD35 MATD67'),
      choice(1, 'MATC01 MATC09 MATC15 MATC32 MATC44 MATC63 MATD01 MATD02 MATD44'),
    ],
  },
]

export const LEVELS = ['A', 'B', 'C', 'D'] as const
/** Lists this short ("STAD68 or STAD78") are part of the core route; longer ones are electives. */
const SHORT_LIST = 2

export type CourseRole = 'required' | 'choose' | 'elective'
export type Relation = 'before' | 'together' | 'after'

export function programRoles(program: ProgramMap): Map<string, CourseRole> {
  const roles = new Map<string, CourseRole>()
  for (const { courses } of program.choices) {
    for (const id of courses) {
      if (roles.get(id) !== 'choose') roles.set(id, courses.length <= SHORT_LIST ? 'choose' : 'elective')
    }
  }
  for (const id of program.required) roles.set(id, 'required')
  return roles
}

type Rules = Readonly<Record<string, PlannerCourseRule>>

/** Courses that name this one as a prerequisite or corequisite. */
export function laterCourses(id: string, rules: Rules): string[] {
  return Object.keys(rules).filter(later => later !== id &&
    [...rules[later].prerequisites ?? [], ...rules[later].corequisites ?? []].some(group => group.includes(id)))
}

/** How other courses relate to the selected one. An earlier requirement wins over "same term". */
export function relationsOf(id: string, rules: Rules): Map<string, Relation> {
  const relations = new Map<string, Relation>(laterCourses(id, rules).map(course => [course, 'after']))
  for (const course of rules[id]?.corequisites?.flat() ?? []) relations.set(course, 'together')
  for (const course of rules[id]?.prerequisites?.flat() ?? []) relations.set(course, 'before')
  return relations
}
