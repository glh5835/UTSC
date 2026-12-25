import { COURSE_MAP } from './courseMap'
import { courseCredits, type PlannerCourse, type PlannerProgram, type PlannerRuleSet, type PlannerState } from './model'

export const CALENDAR_LINK = 'https://utsc.calendar.utoronto.ca/'
export const DEGREE_EXPLORER_LINK = 'https://degreeexplorer.utoronto.ca/'
export const TIMETABLE_LINK = 'https://ttb.utoronto.ca/'

export const SAMPLE_COURSES: readonly PlannerCourse[] = COURSE_MAP.map(({ id, title, skillId }) => ({
  id,
  title,
  credits: courseCredits(id),
  sample: true,
  skillIds: skillId ? [skillId] : undefined,
  officialUrl: `${CALENDAR_LINK}course/${id.toLowerCase()}`,
}))

export const SAMPLE_PROGRAMS: Record<PlannerProgram, PlannerState['terms']> = {
  custom: {},
  'cs-specialist': {
    '1-fall': ['CSCA08H3', 'MATA31H3'],
    '1-winter': ['CSCA48H3', 'MATA22H3', 'MATA37H3'],
    '2-fall': ['CSCB07H3', 'CSCB36H3'],
    '2-winter': ['CSCB09H3', 'CSCB63H3'],
    '3-fall': ['CSCC73H3'],
  },
  'cs-minor': {
    '1-fall': ['CSCA08H3'],
    '1-winter': ['CSCA48H3'],
    '2-fall': ['CSCB07H3'],
  },
  'math-major': {
    '1-fall': ['MATA31H3'],
    '1-winter': ['MATA22H3', 'MATA37H3'],
    '2-fall': ['MATB24H3', 'MATB41H3'],
    '2-winter': ['MATB42H3'],
  },
  'stats-ml-ds': {
    '1-fall': ['CSCA08H3', 'MATA31H3'],
    '1-winter': ['MATA22H3', 'MATA37H3'],
    '2-fall': ['STAB52H3'],
    '2-winter': ['STAB57H3'],
    '3-fall': ['STAC62H3', 'STAC67H3'],
    '3-winter': ['STAD78H3'],
  },
}

const checkProgram = ['gpa', 'program'] as const

// Partial planning examples from the archived UTSC Calendar summary and the project brief.
export const SAMPLE_RULES: PlannerRuleSet = {
  courseRules: {
    CSCA08H3: { exclusions: ['CSCA20H3', 'CSC108H', 'CSC110H', 'CSC120H'], manualChecks: ['preparation'] },
    CSCA20H3: { exclusions: ['CSCA08H3', 'CSC108H', 'CSC110H', 'CSC120H'] },
    CSCA48H3: { prerequisites: [['CSCA08H3']], exclusions: ['CSC148H', 'CSC111H'] },
    CSCB07H3: { prerequisites: [['CSCA48H3']], exclusions: ['CSC207H'], manualChecks: checkProgram },
    CSCB09H3: { prerequisites: [['CSCA48H3']], exclusions: ['CSC209H'], manualChecks: checkProgram },
    CSCB20H3: { manualChecks: ['preparation'] },
    CSCC01H3: { prerequisites: [['CSCB07H3'], ['CSCB09H3']], exclusions: ['CSC301H', 'CSCC40H3', 'CSCD08H3'], manualChecks: checkProgram },
    CSCC11H3: { prerequisites: [['MATB23H3', 'MATB24H3'], ['MATB41H3'], ['STAB52H3']], exclusions: ['CSC311H', 'CSC411H', 'CSCD11H3'], manualChecks: checkProgram },
    CSCC43H3: { prerequisites: [['CSCB09H3'], ['CSCB63H3']], exclusions: ['CSC343H'], manualChecks: checkProgram },
    CSCD43H3: { prerequisites: [['CSCC43H3'], ['CSCC69H3'], ['CSCC73H3']], exclusions: ['CSC443H'], manualChecks: checkProgram },
    CSCD84H3: { prerequisites: [['STAB52H3'], ['CSCB63H3']], exclusions: ['CSC484H', 'CSC384H'], manualChecks: checkProgram },
    STAB22H3: { exclusions: ['ANTC35H3', 'MGEB11H3', 'ECMB11H3', 'POLB11H3', 'PSYB07H3', 'SOCB06H3', 'STAB23H3', 'STAB52H3', 'STAB57H3', 'STA220H', 'STA250H'] },
    STAC32H3: { prerequisites: [['STAB27H3', 'MGEB12H3', 'PSYB06H3', 'PSYC08H3', 'STA221H1']], exclusions: ['STAC33H3'] },
    STAC67H3: { prerequisites: [['STAB57H3']], exclusions: ['STA302H'] },
    STAD78H3: { prerequisites: [['STAB57H3'], ['STAC62H3']] },
  },
  orderRules: [{ course: 'CSCB20H3', before: ['CSCC*', 'CSCD*'] }],
  creditTarget: 20,
  termCreditLimits: { fall: 2.5, winter: 2.5, summer: 2.5 },
}
