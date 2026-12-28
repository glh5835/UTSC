import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { homeActions, homeMarket, homeOccupations, nextHomeOpportunities, validatedOfficialChange, type HomeQuarter } from '../src/features/overview/desktopHomeData'
import type { Opportunity,UtscBundle } from '../src/data/types'

const fixture = (path: string): UtscBundle => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const sample = () => fixture('../public/demo/a2-market-demo.json')
const now = new Date('2026-12-27T19:00:00Z')

describe('desktop homepage evidence', () => {
  it('uses reviewed NOC professional fields with direct matches first', () => {
    expect(homeOccupations('')).toHaveLength(13)
    const occupations = homeOccupations('statistics')
    expect(occupations.map(o => o.noc_2021)).toEqual(['21211','21210','11101','21221','21223'])
    expect(homeOccupations('unknown')).toEqual([])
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
    const actions = homeActions(null, 'statistics', '2', '21211', false, now)
    expect(actions.programName).toBe('Major in Statistics')
    expect(actions.programId).toBe('stats-major')
    expect(actions.occupationMajorRelation).toBe('direct')
    expect(actions.courses.length).toBeGreaterThan(0)
    expect(actions.courses.every(c => c.id[3] === 'B' && c.officialUrl.startsWith('https://utsc.calendar.utoronto.ca/'))).toBeTruthy()
    expect(actions.skills).toEqual([])
    expect(homeActions(null, 'statistics', '5', '21211', false, now).courses).toEqual([])
    expect(homeActions(null, '', '2', '21211', false, now).courses).toEqual([])
  })

  it('identifies mutually exclusive first-year Statistics choices and offers reviewed senior electives', () => {
    const first = homeActions(null, 'statistics', '1', '21211', false, now).courses
    expect(first.find(c=>c.id==='CSCA08H3')).toMatchObject({role:'choose',alternatives:['CSCA20H3']})
    expect(first.find(c=>c.id==='CSCA20H3')).toMatchObject({role:'choose',alternatives:['CSCA08H3']})
    for (const [major,prefix] of [['statistics','STAD'],['computer_science','CSCD']]) {
      const courses = homeActions(null,major,'4','21211',false,now).courses
      expect(courses).toHaveLength(3)
      expect(courses.every(c=>c.id.startsWith(prefix)&&c.role==='elective'&&c.openElective&&c.title&&c.officialUrl.startsWith('https://utsc.calendar.utoronto.ca/'))).toBe(true)
      expect(courses.some(c=>c.id==='STAD29H3')).toBe(false)
    }
  })

  it('keeps course evidence and whole-site sample distinct; no silent cross-bundle fallback when supplied null', () => {
    const bundle = sample()
    const course = homeActions(null, 'statistics', '2', '21211', false, now).courses[0]
    bundle.courses = [{
      course_id: course.id, title: course.title, official_url: course.officialUrl, calendar_year: '2026-27',
      candidate_skill_ids: [bundle.skills[0].skill_id], evidence_text: 'Published course evidence',
      verified_at: '2026-12-25T00:00:00Z', prerequisite_note: null,
    }]
    const actions = homeActions(bundle, 'statistics', '2', '21211', true, now)
    expect(actions.skillBasis).toBe('mixed')
    expect(actions.skills).toHaveLength(3)
    expect(new Set(actions.skills.map(s=>s.id)).size).toBe(3)
    expect(actions.skills.slice(1).every(s=>s.basis==='site-sample'&&s.d===actions.skillSampleD)).toBe(true)
    expect(actions.skills[0]).toMatchObject({ id: bundle.skills[0].skill_id, n: 1, rate: null, d: 1, basis: 'course-candidates' })
    const fallback = homeActions(bundle, 'statistics', '2', '21211', true, now, { courses: null })
    expect(fallback.skillBasis).not.toBe('course-candidates')
    expect(fallback.skills.every(s => s.d === fallback.skillSampleD)).toBeTruthy()
    const noData = homeActions({ ...bundle, manifest: { ...bundle.manifest, run_status: 'failed' } }, 'statistics', '2','21211',false,now)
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
})
