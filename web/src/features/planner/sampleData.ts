import { courseCredits, type PlannerCourse, type PlannerProgram, type PlannerRuleSet, type PlannerState } from './model'

export const CALENDAR_LINK = 'https://utsc.calendar.utoronto.ca/'
export const DEGREE_EXPLORER_LINK = 'https://degreeexplorer.utoronto.ca/'
export const TIMETABLE_LINK = 'https://ttb.utoronto.ca/'

const sampleTitles = {
  CSCA08H3: 'Introduction to Computer Science I',
  CSCA20H3: 'Introduction to Programming',
  CSCA48H3: 'Introduction to Computer Science II',
  CSCB07H3: 'Software Design',
  CSCB09H3: 'Software Tools and Systems Programming',
  CSCB20H3: 'Introduction to Databases and Web Applications',
  CSCB36H3: 'Introduction to the Theory of Computation',
  CSCB63H3: 'Design and Analysis of Data Structures',
  CSCC01H3: 'Introduction to Software Engineering',
  CSCC11H3: 'Introduction to Machine Learning and Data Mining',
  CSCC43H3: 'Introduction to Databases',
  CSCC69H3: 'Operating Systems',
  CSCC73H3: 'Algorithm Design and Analysis',
  CSCD43H3: 'Database System Technology',
  CSCD84H3: 'Artificial Intelligence',
  MATA22H3: 'Linear Algebra I',
  MATA31H3: 'Calculus I for Mathematical Sciences',
  MATA37H3: 'Calculus II for Mathematical Sciences',
  MATB24H3: 'Linear Algebra II',
  MATB41H3: 'Techniques of the Calculus of Several Variables I',
  MATB42H3: 'Techniques of the Calculus of Several Variables II',
  STAB22H3: 'Statistics I',
  STAB27H3: 'Statistics II',
  STAB52H3: 'An Introduction to Probability',
  STAB57H3: 'An Introduction to Statistics',
  STAC32H3: 'Applications of Statistical Methods',
  STAC33H3: 'Introduction to Applied Statistics',
  STAC62H3: 'Stochastic Processes',
  STAC67H3: 'Regression Analysis',
  STAD78H3: 'Machine Learning Theory',
}

const sampleSkills: Record<string, readonly string[]> = {
  CSCA08H3: ['python'],
  CSCB20H3: ['sql'],
  CSCC43H3: ['sql'],
}

export const SAMPLE_COURSES: readonly PlannerCourse[] = Object.entries(sampleTitles).map(([id, title]) => ({
  id,
  title,
  credits: courseCredits(id),
  sample: true,
  skillIds: sampleSkills[id],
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
