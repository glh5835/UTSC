import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import type {UtscBundle} from '../src/data/types'
import {createJobsIndex,emptyFilters,parseFilters,putFilters,filterCount,normal,jobDetailPath} from '../src/features/jobs/model'
import {CANONICAL_ROLE_IDS,formalJobs} from '../src/features/market/criteria'

const fixture=():UtscBundle=>JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json',import.meta.url),'utf8'))
describe('Jobs V0.3 discovery',()=>{
 it('uses the formal six-month scope and preserves latest order by publication date',()=>{
  const b=fixture(),idx=createJobsIndex(b,true)
  expect(idx.window).toMatchObject({postedFrom:'2026-04-27',postedTo:'2026-10-27'})
  expect(idx.rows.every(j=>formalJobs(b,idx.window).some(r=>r.job_key===j.job_key))).toBe(true)
  expect(idx.rows.map(j=>j.job_key)).toEqual(idx.find('',emptyFilters(),'latest').map(j=>j.job_key))
  expect(idx.rows.every((j,i)=>i===0||(idx.rows[i-1].posted_date??'')>=(j.posted_date??''))).toBe(true)
 })
 it('keeps unknown dates in default job results and out of manual date filters',()=>{
  const b=fixture()
  const known={...b.market_jobs[0],job_key:'known',posted_date:'2026-05-01',posted_precision:'date'} as const
  const unknown={...known,job_key:'unknown',posted_date:null,posted_at:null,posted_precision:'unknown',first_seen_at:'2026-06-07T03:00:00Z'} as const
  b.market_jobs=[known,unknown,{...unknown,job_key:'too-old',first_seen_at:'2026-04-27T03:59:59Z'}]
  const idx=createJobsIndex(b,true)
  const find=(query='')=>idx.find('',parseFilters(new URLSearchParams(query)),'latest')
  expect(find()).toEqual([known,unknown])
  expect(find('from=2026-04-27')).toEqual([known])
  expect(find('to=2026-10-27')).toEqual([known])
  expect(find('from=2026-04-27&to=2026-10-27')).toEqual([known])
  expect(find()).toEqual([known,unknown])
 })
 it('preserves shared recruiting URL with distinct stable keys',()=>{
  const b=fixture(),j=b.market_jobs.find(x=>x.role_classification_status==='classified'&&x.career_level_status==='classified'&&x.description_status!=='unavailable'&&x.posted_date)!
  const k={...j,job_key:'distinct-role',job_title:j.job_title+' second'}
  b.market_jobs.push(k,{...j})
  const idx=createJobsIndex(b,true)
  expect(idx.rows.filter(x=>x.job_key===j.job_key)).toHaveLength(1)
  expect(idx.rows.some(x=>x.job_key===k.job_key)).toBe(true)
 })
 it('filters AND between dimensions, OR within',()=>{
  const idx=createJobsIndex(fixture(),true),f=emptyFilters()
  f.role=idx.options.role.slice(0,2);f.area=idx.options.area.slice(0,1)
  expect(idx.find('',f,'latest')).toEqual(idx.rows.filter(j=>f.role.includes(j.role_id!)&&f.area.includes(j.market_area)))
 })
 it('supports normalized title, employer, localized role and exact skill aliases',()=>{
  const idx=createJobsIndex(fixture(),true)
  for(const term of ['EXAMPLE MARKETPLACE','  excel  ','产品分析师','Product Ops','product_analyst'])expect(idx.find(term,emptyFilters(),'relevance').map(j=>j.job_key)).toContain('demo-pa-02')
  expect(idx.find('no-such-company-98765',emptyFilters(),'latest')).toHaveLength(0)
  expect(normal('Power_BI')).toBe(normal('Power BI'))
  expect(normal('C++')).not.toBe(normal('C#'))
  expect(normal('.NET')).not.toBe(normal('NET'))
  expect(normal('Node.js')).toBe('node.js')
 })
 it('matches all or any skills explicitly',()=>{
  const idx=createJobsIndex(fixture(),true),f=emptyFilters();f.tech=idx.options.tech.slice(0,2)
  const any=idx.find('',f,'latest');f.allSkills=true;const all=idx.find('',f,'latest')
  expect(all.every(j=>f.tech.every(id=>j.technical_skill_ids.includes(id)))).toBe(true)
  expect(all.length).toBeLessThanOrEqual(any.length)
 })
 it('round trips filter params and rejects malformed dates',()=>{
  const f=emptyFilters();f.role=['data_analyst','data_engineer'];f.tech=['power_bi'];f.allSkills=true;f.from='2026-10-01';f.to='2026-10-27'
  expect(parseFilters(putFilters(new URLSearchParams({q:'SQL'}),f))).toEqual(f)
  expect(filterCount(f)).toBe(5)
  expect(parseFilters(new URLSearchParams('from=2026-02-30')).from).toBe('')
 })
 it('handles missing source without fabricating it',()=>{
  const b=fixture(),j=b.market_jobs.find(x=>x.role_classification_status==='classified'&&x.career_level_status==='classified'&&x.description_status!=='unavailable'&&x.posted_date)!
  j.source_url=null
  const idx=createJobsIndex(b,true)
  expect(idx.rows.some(x=>x.job_key===j.job_key)).toBe(true)
  expect(idx.sourceLink(j.source_url)).toBeNull()
 })
 it('keeps saved subset and query independent',()=>{
  const idx=createJobsIndex(fixture(),true),ids=new Set(idx.rows.slice(0,2).map(j=>j.job_key))
  expect(idx.find('',emptyFilters(),'latest',ids)).toHaveLength(2)
  expect(idx.find('no-match-123',emptyFilters(),'latest',ids)).toHaveLength(0)
 })
 it('encodes stable job key without private filters',()=>{
  const path=jobDetailPath('id+/?&=é')
  expect(new URLSearchParams(path.split('?')[1]).get('job')).toBe('id+/?&=é')
  expect(path).not.toContain('token')
 })
 it('handles an empty formal dataset',()=>{
  const b=fixture();b.market_jobs=[]
  const idx=createJobsIndex(b,true)
  expect(idx.options.role).toEqual([...CANONICAL_ROLE_IDS].sort())
  expect(idx.find('',emptyFilters(),'latest')).toHaveLength(0)
 })
 it('keeps a selected role across snapshots with and without matching records',()=>{
  const b=fixture()
  const filters=parseFilters(new URLSearchParams('role=software_developer'))
  const initial=createJobsIndex(b,true)
  expect(initial.options.role).toContain('software_developer')
  expect(initial.find('',filters,'latest')).toEqual([])
  const posting={...initial.rows[0],job_key:'demo-software',role_id:'software_developer'}
  b.market_jobs.push(posting)
  const expanded=createJobsIndex(b,true)
  expect(expanded.find('软件开发人员',filters,'relevance')).toEqual([posting])
  expect(expanded.find('Développeur de logiciels',filters,'relevance')).toEqual([posting])
 })
})
