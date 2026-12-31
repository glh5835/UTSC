import type { Opportunity } from '../../data/types'
import type { CanonicalRoleId } from '../market/criteria'

type Major = 'computer_science' | 'statistics' | 'mathematics'

/** Editorial guide for one searched role: what to look at first, never a hiring
 * requirement. `starter` names common beginner skills in no measured order; it shows only
 * until the site's own sample of the role is large enough to rank skills. Every course is
 * in the reviewed course map, and lists are ordered by priority. Courses with only old or
 * no offering evidence (CSCD25, CSCD60, STAD70, STAD80, MATC32) are left out on purpose. */
interface RoleGuide {
  /** Closest official occupation. Vacancies and wages exist only for that whole category.
   * Job Bank lists data analyst under 21223, business analyst under 21221 and data
   * engineer under 21211 (read 2026-12-28). */
  noc: string
  /** Our own judgement of the role itself; the official category can be broader. */
  direct: Major[]
  related: Major[]
  topics: ('data_ai' | 'software' | 'finance' | 'business')[]
  starter: string[]
  courses: string[]
}

/** The eleven roles that the site searches every week. */
export const ROLE_GUIDES = {
  data_analyst: { noc: '21223', direct: ['computer_science', 'statistics', 'mathematics'], related: [],
    topics: ['data_ai', 'business'], starter: ['excel', 'sql', 'python'],
    courses: ['STAB57H3', 'STAB52H3', 'CSCB07H3', 'STAC67H3', 'STAC50H3', 'CSCC43H3', 'STAD37H3', 'CSCD43H3'] },
  business_analyst: { noc: '21221', direct: ['computer_science'], related: ['statistics', 'mathematics'],
    topics: ['business', 'data_ai'], starter: ['excel', 'sql', 'power_bi'],
    courses: ['CSCB07H3', 'STAB57H3', 'CSCC01H3', 'CSCC43H3', 'STAC50H3', 'STAC67H3', 'CSCD03H3', 'CSCD54H3', 'STAD37H3', 'STAD57H3'] },
  data_scientist: { noc: '21211', direct: ['computer_science', 'statistics', 'mathematics'], related: [],
    topics: ['data_ai'], starter: ['python', 'sql', 'r'],
    courses: ['STAB57H3', 'STAB52H3', 'CSCB63H3', 'MATB24H3', 'CSCC11H3', 'STAC67H3', 'STAC58H3', 'CSCC43H3', 'STAD68H3', 'STAD37H3', 'CSCD84H3'] },
  data_engineer: { noc: '21211', direct: ['computer_science'], related: ['statistics', 'mathematics'],
    topics: ['data_ai', 'software'], starter: ['python', 'sql', 'git'],
    courses: ['CSCB63H3', 'CSCB07H3', 'CSCB09H3', 'CSCC43H3', 'CSCC01H3', 'CSCC73H3', 'CSCD43H3', 'STAB57H3', 'STAC50H3', 'STAD37H3'] },
  financial_risk_analyst: { noc: '11101', direct: [], related: ['statistics', 'mathematics'],
    topics: ['finance', 'business'], starter: ['excel', 'sql', 'power_bi'],
    courses: ['STAB52H3', 'STAB57H3', 'MATB44H3', 'STAC70H3', 'STAC62H3', 'STAC67H3', 'MATC46H3', 'STAD57H3'] },
  software_developer: { noc: '21232', direct: ['computer_science'], related: ['mathematics'],
    topics: ['software', 'data_ai'], starter: ['python', 'java', 'git'],
    courses: ['CSCB07H3', 'CSCB63H3', 'CSCB09H3', 'CSCC01H3', 'CSCC09H3', 'CSCD01H3', 'CSCD27H3'] },
  web_developer: { noc: '21234', direct: ['computer_science'], related: [],
    topics: ['software', 'data_ai'], starter: ['html_css', 'javascript', 'git'],
    courses: ['CSCB07H3', 'CSCB09H3', 'CSCC09H3', 'CSCC10H3', 'CSCD01H3', 'CSCD27H3'] },
  actuarial_analyst: { noc: '21210', direct: ['statistics', 'mathematics'], related: [],
    topics: ['finance', 'data_ai'], starter: ['excel', 'r', 'sql'],
    courses: ['STAB52H3', 'STAB57H3', 'MATB44H3', 'MATB42H3', 'STAC62H3', 'STAC67H3', 'STAC70H3', 'MATC46H3', 'STAD57H3', 'STAD37H3'] },
  statistical_analyst: { noc: '21210', direct: ['statistics', 'mathematics'], related: ['computer_science'],
    topics: ['data_ai'], starter: ['r', 'python', 'sql'],
    courses: ['STAB57H3', 'STAB52H3', 'MATB24H3', 'MATB42H3', 'STAC67H3', 'STAC58H3', 'STAC50H3', 'STAC62H3', 'STAD37H3', 'STAD57H3', 'STAD68H3'] },
  cybersecurity_analyst: { noc: '21220', direct: ['computer_science'], related: [],
    topics: ['software'], starter: ['linux', 'python', 'git'],
    courses: ['CSCB09H3', 'CSCB58H3', 'CSCC69H3', 'CSCD27H3', 'CSCD58H3'] },
  it_support: { noc: '22221', direct: ['computer_science'], related: [],
    topics: ['software'], starter: ['communication', 'problem_solving', 'linux'],
    courses: ['CSCB09H3', 'CSCB58H3', 'CSCC69H3', 'CSCC10H3', 'CSCD58H3', 'CSCD27H3'] },
} satisfies Partial<Record<CanonicalRoleId, RoleGuide>>

export type HomeRoleId = keyof typeof ROLE_GUIDES
export const HOME_ROLE_IDS = Object.keys(ROLE_GUIDES) as HomeRoleId[]
export const guideOf = (role: string): RoleGuide | undefined => (ROLE_GUIDES as Record<string, RoleGuide>)[role]

/** Student groups whose members study this field. */
const MAJOR_CLUBS: Readonly<Record<string, readonly string[]>> = {
  computer_science: ['amacss_utsc', 'csecutsc', 'utsc_ccc', 'wicsm_utsc', 'gdgutsc', 'create_uoft', 'ds3_utsc', 'hackthevalley', 'siinai_utsc'],
  statistics: ['amacss_utsc', 'ds3_utsc', 'wicsm_utsc', 'utsc_qfsa'],
  mathematics: ['amacss_utsc', 'wicsm_utsc', 'ds3_utsc', 'utsc_qfsa'],
}
const EARLY_TYPES = ['workshop', 'talk', 'social'], LATER_TYPES = ['competition', 'networking', 'recruitment']

/** The shared topic id, a club in the student's field, or only a coming date. */
export type MatchReason = 'data_ai' | 'software' | 'finance' | 'business' | 'major' | 'upcoming'
export interface HomeSelection { major: string; year: string; role: string }

/** Open to a named group only, such as one co-op programme or one club's members.
 * "UTSC students only" or "non-members welcome" is not such a limit. */
export function restricted(note: string | null): boolean {
  if (!note || /\bopen to (?:all|any|every)\b(?! registered\b[^.]*\bmembers)|\bnon-?members\b/i.test(note)) return false
  return /\bco-?op students?\b|\binternational students\b|\bmembers\b|\bregistered in\b/i.test(note)
}

export function matchOpportunity(item: Opportunity, { major, year, role }: HomeSelection): { score: number; reason: MatchReason } {
  const topics = guideOf(role)?.topics ?? []
  const topic = topics.findIndex(id => item.topic_ids.includes(id))
  const club = MAJOR_CLUBS[major]?.includes(item.organizer_id) ?? false
  const career = topic >= 0
  let score = (career ? 5 - topic : 0) + (club ? 3 : 0)
  // The year only orders otherwise similar matches: posts rarely state one.
  const types = !year ? [] : ['1', '2'].includes(year) ? EARLY_TYPES : LATER_TYPES
  if (score && item.activity_type_ids.some(type => types.includes(type))) score += .5
  if (restricted(item.eligibility_note)) score -= 10
  return { score, reason: career ? topics[topic] : club ? 'major' : 'upcoming' }
}
