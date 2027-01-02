import type { MarketJob, UtscBundle } from '../../data/types'
import { ROLE_LABELS, CAREER_LEVEL_LABELS, MARKET_AREA_LABELS, type BilingualLabel } from '../../data/labels'
import { CANONICAL_ROLE_IDS, formalJobs, knownPostedDate, matchesPostedDate } from '../market/criteria'
import { marketDay, viewFilter } from '../market/marketHistory'
import { display, sourceLink, skillsOf } from '../overview/model'

export const dimensions = ['role','area','level','tech','soft'] as const
export type Dimension = typeof dimensions[number]
export type Filters = Record<Dimension,string[]> & { from:string; to:string; allSkills:boolean }
export const emptyFilters = (): Filters => ({role:[],area:[],level:[],tech:[],soft:[],from:'',to:'',allSkills:false})
export type Sort = 'latest' | 'relevance'
export const normal = (s:string) => s.normalize('NFKC').toLocaleLowerCase('en').replace(/[_\s-]+/g,' ').trim()
const date = (s:string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s+'T00:00:00Z')) && new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s ? s : ''
export function parseFilters(p:URLSearchParams): Filters {
 const f=emptyFilters()
 for(const d of dimensions) f[d]=[...new Set(p.getAll(d).filter(Boolean))]
 f.from=date(p.get('from')??''); f.to=date(p.get('to')??''); f.allSkills=p.get('match')==='all'
 if(f.from && f.to && f.from>f.to) [f.from,f.to]=[f.to,f.from]
 return f
}
export function putFilters(p:URLSearchParams,f:Filters){
 for(const d of dimensions){p.delete(d);for(const v of f[d])p.append(d,v)}
 for(const k of ['from','to'] as const){p.delete(k);if(f[k])p.set(k,f[k])}
 p.delete('match');if(f.allSkills)p.set('match','all')
 return p
}
export function filterCount(f:Filters){return dimensions.reduce((n,d)=>n+f[d].length,0)+Number(!!f.from)+Number(!!f.to)}
export function createJobsIndex(bundle:UtscBundle,demo:boolean,now=new Date()){
 const day=marketDay(bundle,demo,now)
 const window=viewFilter(new URLSearchParams(),day)
 // Use the same default job sample as the market pages.
 // Do not treat a shared application URL as a duplicate.
 const seen=new Set<string>()
 const rows=formalJobs(bundle,window).filter(j=>j.description_status!=='unavailable' &&
   !/\[(closed|expired)\]|\((closed|expired)\)|position filled/i.test(j.job_title))
  .filter(j=>{if(seen.has(j.job_key))return false;seen.add(j.job_key);return true})
  .sort(latest)
 const skillMap=new Map(bundle.skills.map(s=>[s.skill_id,s]))
 const skillName=(id:string)=>display(skillMap.get(id)?.label??id)
 const labels=(id:string|null,map:Record<string,BilingualLabel>)=>Object.values(map[id??'']??{})
 const entries=rows.map(job=>({
  job, title:normal(job.job_title), company:normal(job.employer_name??''),
  text:normal([job.job_title,job.employer_name,job.role_id,...labels(job.role_id,ROLE_LABELS),
   ...labels(job.market_area,MARKET_AREA_LABELS),...labels(job.career_level,CAREER_LEVEL_LABELS),
   ...skillsOf(job).flatMap(id=>[id,skillName(id),...(skillMap.get(id)?.aliases??[])])].join(' ')),
  tokens:skillsOf(job).flatMap(id=>[id,skillName(id),...(skillMap.get(id)?.aliases??[])]).map(normal)
 }))
 const options:Record<Dimension,string[]>={role:[...CANONICAL_ROLE_IDS].sort(),area:[],level:[],tech:[],soft:[]}
 const sets={area:new Set<string>(),level:new Set<string>(),tech:new Set<string>(),soft:new Set<string>()}
 for(const j of rows){
  if(j.market_area!=='unknown')sets.area.add(j.market_area)
  sets.level.add(j.career_level)
  if(j.description_analyzable){j.technical_skill_ids.forEach(s=>sets.tech.add(s));j.soft_skill_ids.forEach(s=>sets.soft.add(s))}
 }
 for(const d of ['area','level','tech','soft'] as const) options[d]=[...sets[d]].sort((a,b)=> (d==='tech'||d==='soft'?skillName(a).localeCompare(skillName(b)):a.localeCompare(b)))
 function find(q:string,f:Filters,sort:Sort, saved?:ReadonlySet<string>){
  const term=normal(q), words=term.split(' ').filter(Boolean)
  const dates = { postedFrom: f.from || null, postedTo: f.to || null }
  // Preserve meaningful punctuation. Atomic skill searches cannot accidentally match a different language.
  const skillAliases=[...skillMap.values()].flatMap(s=>[normal(s.skill_id),normal(s.label),...s.aliases.map(normal)])
  const exactSkill=!!term && skillAliases.includes(term)
  const selected=(d:Dimension,val:string)=>!f[d].length||f[d].includes(val)
  const matchSkills=(ids:string[],wanted:string[])=>!wanted.length || (f.allSkills?wanted.every(v=>ids.includes(v)):wanted.some(v=>ids.includes(v)))
  const matched=entries.filter(({job:j,text,tokens,title,company})=>
   (!saved||saved.has(j.job_key)) && selected('role',j.role_id??'')&&selected('area',j.market_area)&&selected('level',j.career_level)&&
   matchSkills(j.description_analyzable?j.technical_skill_ids:[],f.tech)&&matchSkills(j.description_analyzable?j.soft_skill_ids:[],f.soft)&&
   matchesPostedDate(j, dates)&&
   (!term||(exactSkill?tokens.includes(term)||title===term||company===term:words.every(w=>text.includes(w)))))
  const score=(r:typeof entries[number])=>Number(r.title===term)*20+Number(r.title.includes(term))*8+Number(r.company.includes(term))*4+Number(r.tokens.includes(term))*5
  if(sort==='relevance' && term) matched.sort((a,b)=>score(b)-score(a)||latest(a.job,b.job))
  return matched.map(r=>r.job)
 }
 return {rows, options, skillName, find, window, demo, sourceLink}
}
function latest(a:MarketJob,b:MarketJob){return (knownPostedDate(b)??'').localeCompare(knownPostedDate(a)??'')||a.job_key.localeCompare(b.job_key)}
export type JobsIndex=ReturnType<typeof createJobsIndex>
export const jobDetailPath=(id:string)=>'/jobs?'+new URLSearchParams({job:id})
