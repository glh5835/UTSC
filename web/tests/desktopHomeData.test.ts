import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { homeActions, homeCategories, homeMarket, homeRoles, nextHomeOpportunities, validatedOfficialChange, type HomeQuarter } from '../src/features/overview/desktopHomeData'
import { HOME_ROLE_IDS, restricted, ROLE_GUIDES } from '../src/features/overview/homeMatch'
import { COURSE_BY_ID } from '../src/features/planner/courseMap'
import official from '../src/data/official_market.json'
import type { Opportunity,UtscBundle } from '../src/data/types'

const fixture = (path: string): UtscBundle => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const sample = () => fixture('../public/demo/a2-market-demo.json')
const now = new Date('2026-12-27T19:00:00Z')

describe('desktop homepage evidence', () => {
  it('lists every role with those that fit the major first', () => {
    expect(homeRoles('').map(r => r.id)).toEqual(HOME_ROLE_IDS)
    expect(HOME_ROLE_IDS).toHaveLength(11)
    const roles = homeRoles('statistics')
    expect(roles.filter(r => r.relation === 'direct').map(r => r.id)).toEqual(['data_analyst','data_scientist','actuarial_analyst','statistical_analyst'])
    expect(roles.filter(r => r.relation === 'related').map(r => r.id)).toEqual(['business_analyst','data_engineer','financial_risk_analyst'])
    expect(homeRoles('computer_science').filter(r => r.relation === 'related').map(r => r.id)).toEqual(['statistical_analyst'])
    expect(homeRoles('mathematics').find(r => r.id === 'data_engineer')!.relation).toBe('related')
    // Roles outside the major's fields stay selectable, after the others.
    expect(roles.slice(7).map(r => r.id)).toEqual(['software_developer','web_developer','cybersecurity_analyst','it_support'])
  })

  it('groups the eleven roles into nine official categories without losing one', () => {
    for (const major of ['', 'computer_science', 'statistics', 'mathematics']) {
      const categories = homeCategories(homeRoles(major))
      expect(categories).toHaveLength(9)
      expect(categories.flatMap(c => c.roles.map(r => r.id)).sort()).toEqual([...HOME_ROLE_IDS].sort())
    }
    const shared = homeCategories(homeRoles('statistics')).filter(c => c.roles.length > 1)
    expect(shared.map(c => c.occupation.noc_2021).sort()).toEqual(['21210', '21211'])
  })
  it('uses same-region official quarters and separately labelled offered wages', () => {
    const market = homeMarket('21211')!
    expect(market).toMatchObject({
      change: 25, changeFrom: '2025-Q4', changeTo: '2026-Q3',
      previousFrom: '2024-Q4', previousTo: '2025-Q3', averageWage: 48.58, entryWage: 34.81,
    })
    expect(market.series[0].quarter).toBe('2024-Q1')
    expect(market.series.at(-1)).toMatchObject({ quarter: '2026-Q3', vacancies: 1485 })
    expect(homeMarket('41220')).toMatchObject({ series: [], change: null, averageWage: null, entryWage: null })
    expect(homeMarket('')).toBeNull()
    expect(homeMarket('21234')).toMatchObject({ lowQuality: true, entryWage: null })
  })

  it('refuses missing/F/non-consecutive/zero-baseline or inconsistent changes', () => {
    const q = homeMarket('21211')!.series.slice(-8)
    expect(validatedOfficialChange(q, 25)).toBe(25)
    const replace = (index: number, patch: Partial<HomeQuarter>) => q.map((p, i) => i === index ? { ...p, ...patch } : p)
    expect(validatedOfficialChange(replace(7, { vacancies: null }), 25)).toBeNull()
    expect(validatedOfficialChange(replace(2, { quality: 'F' }), 25)).toBeNull()
    expect(validatedOfficialChange(replace(2, { quarter: q[1].quarter }), 25)).toBeNull()
    expect(validatedOfficialChange(q.map((p, i) => i < 4 ? { ...p, vacancies: 0 } : p), 25)).toBeNull()
    expect(validatedOfficialChange(q, 30)).toBeNull()
  })

  it('uses evidence-backed programme examples, not a fabricated term or role crosswalk', () => {
    const actions = homeActions(null, 'statistics', '2', 'data_scientist', false, now)
    expect(actions.programName).toBe('Major in Statistics')
    expect(actions.programId).toBe('stats-major')
    expect(actions.courses.length).toBeGreaterThan(0)
    expect(actions.courses.every(c => c.id[3] === 'B' && c.officialUrl.startsWith('https://utsc.calendar.utoronto.ca/'))).toBeTruthy()
    expect(actions.skills).toEqual([])
    // Fifth year and beyond still take D-level courses.
    expect(homeActions(null, 'statistics', '5', 'data_scientist', false, now).courses).toEqual(homeActions(null, 'statistics', '4', 'data_scientist', false, now).courses)
    expect(homeActions(null, '', '2', 'data_scientist', false, now).courses).toEqual([])
  })

  it('identifies mutually exclusive first-year Statistics choices and offers reviewed senior electives', () => {
    const first = homeActions(null, 'statistics', '1', 'data_scientist', false, now).courses
    expect(first.find(c=>c.id==='CSCA08H3')).toMatchObject({role:'choose',alternatives:['CSCA20H3']})
    expect(first.find(c=>c.id==='CSCA20H3')).toMatchObject({role:'choose',alternatives:['CSCA08H3']})
    for (const [major,prefix] of [['statistics','STAD'],['computer_science','CSCD']]) {
      const courses = homeActions(null,major,'4','data_scientist',false,now).courses
      expect(courses).toHaveLength(3)
      expect(courses.every(c=>c.id.startsWith(prefix)&&c.role==='elective'&&c.openElective&&c.title&&c.officialUrl.startsWith('https://utsc.calendar.utoronto.ca/'))).toBe(true)
      expect(courses.some(c=>c.id==='STAD29H3')).toBe(false)
    }
  })

  it('keeps course evidence and whole-site sample distinct; no silent cross-bundle fallback when supplied null', () => {
    const bundle = sample()
    const course = homeActions(null, 'statistics', '2', '', false, now).courses[0]
    bundle.courses = [{
      course_id: course.id, title: course.title, official_url: course.officialUrl, calendar_year: '2026-27',
      candidate_skill_ids: [bundle.skills[0].skill_id], evidence_text: 'Published course evidence',
      verified_at: '2026-12-25T00:00:00Z', prerequisite_note: null,
    }]
    const actions = homeActions(bundle, 'statistics', '2', '', true, now)
    expect(actions.skillBasis).toBe('mixed')
    expect(actions.skills).toHaveLength(3)
    expect(new Set(actions.skills.map(s=>s.id)).size).toBe(3)
    expect(actions.skills.slice(1).every(s=>s.basis==='site-sample'&&s.d===actions.skillSampleD)).toBe(true)
    expect(actions.skills[0]).toMatchObject({ id: bundle.skills[0].skill_id, n: 1, rate: null, d: 1, basis: 'course-candidates' })
    const fallback = homeActions(bundle, 'statistics', '2', '', true, now, { courses: null })
    expect(fallback.skillBasis).not.toBe('course-candidates')
    expect(fallback.skills.every(s => s.d === fallback.skillSampleD)).toBeTruthy()
    const noData = homeActions({ ...bundle, manifest: { ...bundle.manifest, run_status: 'failed' } }, 'statistics', '2','',false,now)
    expect(noData).toMatchObject({ skills: [], resourceCount: null, opportunities: [] })
  })

  it('does not surface closed, date-unknown, unreviewed or changed opportunities as next event', () => {
    const bundle = sample()
    const valid: Opportunity = {
      opportunity_id: 'test_event', kind: 'event', title: 'Test', organizer_id:'test',
      source_url:'https://utsc.utoronto.ca/test', source_post_id:null, source_post_ids:[],
      description:null, activity_type_ids:[], topic_ids:[], skill_ids:[], beginner_level:'unknown',
      eligibility_note:null, format:'online', location:null, start_at:null,end_at:null,deadline_at:null,
      timezone:'America/Toronto',date_precision:'date',start_date:'2027-01-03',end_date:'2027-01-03',
      deadline_date:'2027-01-02',start_precision:'date',end_precision:'date',deadline_precision:'date',
      start_date_text:null,end_date_text:null,deadline_date_text:null,verified_at:'2026-12-26T00:00:00Z',
      review_status:'approved', classification_reasons:[], registration_url:'https://utsc.utoronto.ca/test',
      source_updated_at:null, content_revision:1,change_pending:false,
    }
    bundle.opportunities = [valid]
    expect(nextHomeOpportunities(bundle,now)).toEqual([valid])
    expect(nextHomeOpportunities(bundle,now,{test_event:'auto_candidate'})).toEqual([])
    expect(nextHomeOpportunities(bundle,now,{test_event:'human_approved'})).toEqual([valid])
    for (const patch of [
      { deadline_date:'2026-12-26' }, { review_status:'pending' },
      { start_date:'2026-12-26',end_date:'2026-12-26' }, {start_precision:'unknown' as const}, { change_pending:true },
      { deadline_precision:'datetime' as const, deadline_at:null },
    ]) {
      bundle.opportunities = [{ ...valid,...patch }]
      expect(nextHomeOpportunities(bundle,now)).toEqual([])
    }
    // ACE-style: no registration link; QIS-style: no deadline. Both
    // retain original source evidence and rank purely by chronological start.
    const noRegistration = {...valid,opportunity_id:'ace',registration_url:null,start_date:'2027-01-09',end_date:'2027-01-09',deadline_date:'2027-01-04'}
    const noDeadline = {...valid,opportunity_id:'qis',start_date:'2027-01-15',end_date:'2027-01-30',deadline_precision:'unknown' as const,deadline_date:null}
    const far = {...valid,opportunity_id:'later',start_date:'2027-03-05',end_date:'2027-03-05',deadline_date:'2027-03-01'}
    bundle.opportunities=[far,noDeadline,noRegistration,valid]
    expect(nextHomeOpportunities(bundle,now).map(o=>o.opportunity_id)).toEqual(['test_event','ace','qis'])
    bundle.opportunities=[far,noDeadline,noRegistration]
    expect(nextHomeOpportunities(bundle,now).map(o=>o.opportunity_id)).toEqual(['ace','qis','later'])
    bundle.opportunities=[{...valid,start_date:'2026-12-20',end_date:null,end_precision:'unknown'}]
    expect(nextHomeOpportunities(bundle,now)).toEqual([])
    bundle.opportunities=[{...valid,start_date:'2026-12-20',end_date:'2027-01-03'}]
    expect(nextHomeOpportunities(bundle,now)).toHaveLength(1)
    bundle.opportunities=[{...valid,deadline_date:'2026-12-27'}]
    expect(nextHomeOpportunities(bundle,now)).toHaveLength(1)
    bundle.opportunities=[{...valid,deadline_precision:'datetime',deadline_at:'2026-12-27T19:00:00Z'}]
    expect(nextHomeOpportunities(bundle,now)).toEqual([])
    bundle.opportunities=[{...valid,source_url:'javascript:alert(1)'}]
    expect(nextHomeOpportunities(bundle,now)).toEqual([])
    bundle.opportunities=[{...valid,start_date:'2027-02-30'}]
    expect(nextHomeOpportunities(bundle,now)).toEqual([])
    // Same source post gives only the earliest eligible session on the compact homepage.
    bundle.opportunities=[
      {...valid,opportunity_id:'club_session_b',source_post_id:'series',start_date:'2027-01-04',end_date:'2027-01-04'},
      {...valid,opportunity_id:'club_session_a',source_post_id:'series'},
      noRegistration,noDeadline,
    ]
    expect(nextHomeOpportunities(bundle,now).map(o=>o.opportunity_id)).toEqual(['club_session_a','ace','qis'])
  })

  it('gives every role an official occupation and courses that exist in the course map', () => {
    for (const { noc, starter, courses } of Object.values(ROLE_GUIDES)) {
      expect(official.occupations.some(o => o.noc_2021 === noc)).toBe(true)
      expect(new Set(starter).size).toBe(3)
      expect(new Set(courses).size).toBe(courses.length)
      expect(courses.filter(id => !COURSE_BY_ID.has(id))).toEqual([])
    }
  })

  it('sets aside only posts limited to a named group', () => {
    for (const note of ['Eligibility: Management Co-op students', 'Open to ALL Registered HOSA UTSC members', 'Eligibility: international students',
      "Exclusively for undergraduate students registered in CPA Ontario's PSAP program.", 'Exclusively for registered members']) expect(restricted(note), note).toBe(true)
    for (const note of [null, 'UTSC students only', 'Open to all University of Toronto students', 'Members and non-members welcome', 'Open to all registered U of T students',
      'Open to delegates, non-delegates, and students outside of UTSC', 'Open to students who first attend one preparation session: Wed, Jan 13']) expect(restricted(note), String(note)).toBe(false)
  })

  it('changes courses and starter skills with the role, and keeps a required course in view', () => {
    const bundle = sample()
    bundle.skills = [...new Set(Object.values(ROLE_GUIDES).flatMap(g => g.starter))].map(id => ({ ...bundle.skills[0], skill_id: id, label: id }))
    bundle.market_jobs = []
    const pick = (role: string) => homeActions(bundle, 'computer_science', '3', role, true, now)
    const web = pick('web_developer'), data = pick('data_scientist')
    expect(web.courses.map(c => c.id)).toEqual(['CSCC09H3', 'CSCC10H3', 'CSCC37H3'])
    expect(data.courses.map(c => c.id)).toEqual(['CSCC11H3', 'CSCC43H3', 'CSCC37H3'])
    expect(web.courses.map(c => c.careerMatch)).toEqual([true, true, false])
    expect(web.skills.map(s => s.id)).toEqual(['html_css', 'javascript', 'git'])
    expect(data.skills.map(s => s.id)).toEqual(['python', 'sql', 'r'])
    expect(web.skills.every(s => s.basis === 'starter')).toBe(true)
    // The same role gives the same skills for every major and year.
    for (const major of ['computer_science', 'statistics', 'mathematics']) for (const year of ['1', '2', '3', '4', '5']) {
      expect(homeActions(bundle, major, year, 'data_scientist', true, now).skills.map(s => s.id)).toEqual(['python', 'sql', 'r'])
    }
  })

  it('ranks skills by the role sample once it has twenty analyzable postings', () => {
    const bundle = sample()
    const job = bundle.market_jobs.find(j => j.role_id && j.description_analyzable && j.career_level_status === 'classified')!
    const skill = (id: string) => ({ ...bundle.skills[0], skill_id: id, label: id, category: 'technical' as const })
    bundle.skills = ['excel', 'sql', 'power_bi', 'tableau', 'python'].map(skill)
    const postings = (count: number) => Array.from({ length: count }, (_, i) => ({
      ...job, job_key: 'test:' + i, source_job_id: String(i), role_id: 'financial_risk_analyst', role_subtype: 'risk_analysis' as const,
      description_analyzable: true, soft_skill_ids: [], posted_date: '2026-10-0' + (i % 9 + 1),
      technical_skill_ids: ['tableau', ...(i < 9 ? ['excel'] : []), ...(i < 4 ? ['sql'] : [])],
    }))
    const pick = (role = 'financial_risk_analyst') => homeActions(bundle, '', '', role, true, now)
    bundle.market_jobs = postings(19)
    expect(pick()).toMatchObject({ roleSampleD: 19, skillBasis: 'starter' })
    expect(pick().skills.map(s => s.id)).toEqual(['excel', 'sql', 'power_bi'])
    bundle.market_jobs = postings(20)
    expect(pick()).toMatchObject({ roleSampleD: 20, skillBasis: 'role-sample' })
    expect(pick().skills.map(s => [s.id, s.n, s.d])).toEqual([['tableau', 20, 20], ['excel', 9, 20], ['sql', 4, 20]])
    // Another role never borrows this sample.
    expect(pick('data_analyst')).toMatchObject({ roleSampleD: 0, skillBasis: 'starter' })
  })

  it('picks opportunities for the career and field, then lists them by date', () => {
    const bundle = sample()
    const base: Opportunity = {
      ...bundle.opportunities[0], kind: 'event', organizer_id: 'other', source_url: 'https://utsc.utoronto.ca/test',
      source_post_id: null, topic_ids: [], activity_type_ids: [], eligibility_note: null, timezone: 'America/Toronto',
      start_precision: 'date', end_precision: 'unknown', end_date: null, deadline_precision: 'unknown', deadline_date: null,
      review_status: 'approved', change_pending: false, source_updated_at: null, verified_at: '2026-12-26T00:00:00Z',
    }
    const event = (id: string, day: string, patch: Partial<Opportunity> = {}) => ({ ...base, opportunity_id: id, start_date: day, ...patch })
    bundle.opportunities = [
      event('party', '2027-01-04'), event('talk', '2027-01-05'), event('walk', '2027-01-06'),
      event('finance', '2027-01-20', { topic_ids: ['finance'] }), event('ai', '2027-02-06', { topic_ids: ['data_ai'] }),
      event('closed_group', '2027-01-07', { topic_ids: ['data_ai', 'finance'], eligibility_note: 'Exclusively for registered members' }),
      event('call', '2027-01-01', { kind: 'ongoing_opportunity', organizer_id: 'amacss_utsc', start_precision: 'unknown', start_date: null }),
    ]
    const pick = (major: string, role: string) => {
      const actions = homeActions(bundle, major, '2', role, true, now)
      return actions.opportunities.map(o => o.opportunity_id + ':' + actions.opportunityReasons[o.opportunity_id])
    }
    expect(pick('statistics', 'data_scientist')).toEqual(['party:upcoming', 'ai:data_ai', 'call:major'])
    expect(pick('statistics', 'financial_risk_analyst')).toEqual(['party:upcoming', 'finance:finance', 'call:major'])
    expect(pick('', '')).toEqual(['party:upcoming', 'talk:upcoming', 'walk:upcoming'])
  })
})
