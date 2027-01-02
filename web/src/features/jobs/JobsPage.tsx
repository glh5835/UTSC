import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Link,useLocation,useNavigate,useNavigationType} from 'react-router-dom'
import {Icon} from '../../components/Pocket'
import {useLanguage} from '../../i18n/LanguageContext'
import {useDataVersion} from '../../data/DataVersionContext'
import {usePageTitle} from '../../usePageTitle'
import {labelFor,ROLE_LABELS,CAREER_LEVEL_LABELS,MARKET_AREA_LABELS,DATE_PRECISION_LABELS} from '../../data/labels'
import type {MarketJob,UtscBundle} from '../../data/types'
import type {TxKey} from '../../i18n/en'
import {DatasetStatePanels,useMarketBundle} from '../market/useMarketBundle'
import {knownPostedDate} from '../market/criteria'
import {useFavorites} from '../favorites/FavoritesContext'
import {useTabSaves} from '../overview/Jobs'
import {skillsOf,sourceLink} from '../overview/model'
import {createJobsIndex,dimensions,emptyFilters,filterCount,parseFilters,putFilters,jobDetailPath,type Filters,type Dimension,type JobsIndex,type Sort} from './model'
import {JobSaveButton} from './JobSaveButton'
import './jobs.css'

type Saves=ReturnType<typeof useTabSaves>
const groupKeys:Record<Dimension,TxKey>={role:'jobs.role',area:'jobs.location',level:'jobs.level',tech:'jobs.technical',soft:'jobs.soft'}
const limitFor=(p:URLSearchParams)=>Math.max(20,Math.min(1000,Number(p.get('n'))||20))
const positionKey=(key:string)=>'utsc.jobs.scroll.'+key
function remember(key:string){try{sessionStorage.setItem(positionKey(key),String(window.scrollY))}catch{/* optional */}}
function restore(key:string){try{return Number(sessionStorage.getItem(positionKey(key)))||0}catch{return 0}}
function useLabels(index:JobsIndex){
 const {lang}=useLanguage()
 return (d:Dimension,v:string)=>d==='role'?labelFor(ROLE_LABELS,v,lang):d==='area'?labelFor(MARKET_AREA_LABELS,v,lang):d==='level'?labelFor(CAREER_LEVEL_LABELS,v,lang):index.skillName(v)
}
function Search({q,submit}:{q:string;submit:(s:string)=>void}){
 const {t}=useLanguage(), [value,setValue]=useState(q),[focus,setFocus]=useState(false)
 const composing=useRef(false), input=useRef<HTMLInputElement>(null)
 useEffect(()=>setValue(q),[q])
 return <form role="search" className="jobs-search" onSubmit={e=>{e.preventDefault();if(composing.current)return;submit(value.trim());input.current?.blur();setFocus(false)}}>
 <Icon name="search"/><input ref={input} type="search" enterKeyHint="search" aria-label={t('overview.search')} placeholder={t('overview.search')} value={value} onChange={e=>setValue(e.target.value)} onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)} onCompositionStart={()=>composing.current=true} onCompositionEnd={()=>composing.current=false} onKeyDown={e=>{if(e.key==='Escape'){setValue(q);input.current?.blur()}}}/>
 {value&&<button type="button" className="jobs-icon" aria-label={t('overview.clear')} onClick={()=>{setValue('');submit('');input.current?.focus()}}><Icon name="close"/></button>}
 <button type="submit" className="jobs-send" aria-label={t('overview.search')}><Icon name="arrow"/></button>
 {focus&&<button type="button" className="jobs-cancel" onMouseDown={e=>e.preventDefault()} onClick={()=>{setValue(q);input.current?.blur()}}>{t('overview.cancel')}</button>}
 </form>
}
function Mark({company}:{company:string}){return <span className="job-mark" aria-hidden="true">{company.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase()||'·'}</span>}
function Meta({job}:{job:MarketJob}){
 const {lang}=useLanguage()
 const postedDate=knownPostedDate(job)
 return <div className="job-meta">{job.market_area!=='unknown'&&<span>{labelFor(MARKET_AREA_LABELS,job.market_area,lang)}</span>}<span>{labelFor(CAREER_LEVEL_LABELS,job.career_level,lang)}</span>{postedDate?<time dateTime={postedDate}>{postedDate}</time>:<span>{labelFor(DATE_PRECISION_LABELS,'unknown',lang)}</span>}</div>
}
function Card({job,index,saves,href,onOpen}:{job:MarketJob;index:JobsIndex;saves:Saves;href:string;onOpen:()=>void}){
 const skills=skillsOf(job)
 return <article className="job-card">
 <div className="job-card-main"><Mark company={job.employer_name??''}/><div><h2><Link to={href} state={{fromJobs:true}} onClick={onOpen}>{job.job_title}</Link></h2>{job.employer_name&&<p className="job-company">{job.employer_name}</p>}</div><JobSaveButton id={job.job_key} title={job.job_title} saves={saves}/></div>
 <Meta job={job}/><div className="job-tags">{skills.slice(0,3).map(id=><span key={id}>{index.skillName(id)}</span>)}{skills.length>3&&<span>+{skills.length-3}</span>}</div>
 </article>
}
function FilterSheet({draft,setDraft,index,count,close,apply}:{draft:Filters;setDraft:(f:Filters)=>void;index:JobsIndex;count:number;close:()=>void;apply:()=>void}){
 const {t}=useLanguage(), label=useLabels(index),ref=useRef<HTMLDialogElement>(null)
 const manualDates=!!(draft.from||draft.to)
 useEffect(()=>{const dialog=ref.current;dialog?.showModal();const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{dialog?.close();document.body.style.overflow=old}},[])
 function toggle(d:Dimension,v:string){setDraft({...draft,[d]:draft[d].includes(v)?draft[d].filter(x=>x!==v):[...draft[d],v]})}
 return <dialog className="jobs-dialog jobs-filter" ref={ref} aria-label={t('jobs.filters')} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <header><h2>{t('jobs.filters')}</h2><button type="button" onClick={()=>setDraft(emptyFilters())}>{t('jobs.reset')}</button><button className="jobs-icon" aria-label={t('menu.close')} onClick={close}><Icon name="close"/></button></header>
 <div className="jobs-filter-scroll"><p className="jobs-note">{t('jobs.filterLogic')}</p>
 {dimensions.map(d=><fieldset key={d}><legend>{t(groupKeys[d])}</legend><div className="jobs-options">{index.options[d].map(v=><label key={v}><input type="checkbox" checked={draft[d].includes(v)} onChange={()=>toggle(d,v)}/>{label(d,v)}</label>)}</div></fieldset>)}
 <label className="jobs-all-skills"><input type="checkbox" checked={draft.allSkills} onChange={e=>setDraft({...draft,allSkills:e.target.checked})}/>{t('jobs.matchAll')}</label>
 <fieldset><legend>{t('jobs.date')}</legend><div className="jobs-dates"><label>{t('jobs.from')}<input type="date" value={draft.from} max={draft.to||index.window.postedTo||undefined} onChange={e=>setDraft({...draft,from:e.target.value})}/></label><label>{t('jobs.to')}<input type="date" value={draft.to} min={draft.from||index.window.postedFrom||undefined} onChange={e=>setDraft({...draft,to:e.target.value})}/></label></div>
 <p className="jobs-note">{t(manualDates?'market.dateNote':'market.defaultDateNote')}</p></fieldset>
 <p className="jobs-note">{t('jobs.unsupported')}</p></div><footer><button className="jobs-primary" onClick={apply} disabled={!!draft.from&&!!draft.to&&draft.from>draft.to}>{t('jobs.show',{count})}</button></footer>
 </dialog>
}
function Detail({job,index,saves,onBack}:{job:MarketJob|undefined;index:JobsIndex;saves:Saves;onBack:()=>void}){
 const {t,lang}=useLanguage(),[feedback,setFeedback]=useState(''),[shareOpen,setShareOpen]=useState(false)
 const clean=job?new URL(jobDetailPath(job.job_key).replace('/jobs?', '#/jobs?'),location.origin+'/').href:''
 async function share(){if(navigator.share){try{await navigator.share({title:job?.job_title,url:clean});return}catch(e){if(e instanceof DOMException&&e.name==='AbortError')return}}setShareOpen(true)}
 async function copy(){try{await navigator.clipboard.writeText(clean);setFeedback(t('jobs.copied'))}catch{setFeedback(t('jobs.copyFailed'))}}
 if(!job)return <section className="jobs-empty"><button onClick={onBack}>← {t('overview.back')}</button><h1>{t('overview.noJob')}</h1><Link to="/jobs">{t('overview.all')}</Link></section>
 const source=index.demo?null:sourceLink(job.source_url)
 return <div className="job-detail">
 <div className="job-detail-top"><button className="jobs-back" onClick={onBack}>← {t('jobs.back')}</button><div><JobSaveButton id={job.job_key} title={job.job_title} saves={saves}/><button className="jobs-icon" aria-label={t('jobs.share')} onClick={share}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M6 10H4v11h16V10h-2"/></svg></button></div></div>
 {saves.failure&&<p role="alert" className="jobs-note">{t('overview.noSave')}</p>}
 <article className="job-detail-hero"><Mark company={job.employer_name??''}/><h1>{job.job_title}</h1>{job.employer_name&&<p className="job-company">{job.employer_name}</p>}<Meta job={job}/>{job.role_id&&<p className="job-role">{labelFor(ROLE_LABELS,job.role_id,lang)}</p>}</article>
 {shareOpen&&<section className="job-detail-section"><h2>{t('jobs.share')}</h2><p className="jobs-note">{t('jobs.shareNote')}</p><input aria-label={t('jobs.share')} readOnly value={clean} onFocus={e=>e.target.select()}/><button className="jobs-primary" onClick={copy}>{t('jobs.copy')}</button><button onClick={()=>setShareOpen(false)}>{t('menu.close')}</button><p role="status">{feedback}</p></section>}
 <section className="job-detail-section"><h2>{t('jobs.description')}</h2><p>{t('jobs.descriptionMissing')}</p></section>
 <section className="job-detail-section"><h2>{t('jobs.skills')}</h2><p className="jobs-note">{t('jobs.skillsNote')}</p>{(['tech','soft'] as const).map(d=>{const ids=job.description_analyzable?(d==='tech'?job.technical_skill_ids:job.soft_skill_ids):[];return <div key={d}><h3>{t(groupKeys[d])}</h3>{ids.length?<div className="job-tags">{[...new Set(ids)].map(id=><Link key={id} to={'/resources?'+new URLSearchParams({q:index.skillName(id)})}>{index.skillName(id)}</Link>)}</div>:<p className="jobs-note">{t('jobs.noneKnown')}</p>}</div>})}</section>
 <section className="job-detail-section"><h2>{t('jobs.source')}</h2><p>{t('overview.seen')} · {new Date(job.first_seen_at).toISOString().slice(0,10)} UTC</p><p className="jobs-note">{t('overview.availability')}</p>{source?<p>{new URL(source).hostname}</p>:<p>{t('jobs.noSource')}</p>}</section>
 <div className="job-apply">{source?<a href={source} target="_blank" rel="noopener noreferrer" className="jobs-primary">{t('jobs.openOriginal')} ↗</a>:<span>{t('jobs.noSource')}</span>}<small>{t('jobs.external')}</small></div>
 </div>
}
function Content({bundle,demo}:{bundle:UtscBundle;demo:boolean}){
 const {t}=useLanguage(),loc=useLocation(),navigate=useNavigate(),action=useNavigationType(),auth=useFavorites()
 const scope=auth?auth.userId?'user.'+auth.userId:'guest':'public'
 const saves=useTabSaves(scope+'.'+bundle.manifest.dataset_version, !demo)
 const index=useMemo(()=>createJobsIndex(bundle,demo),[bundle,demo]),label=useLabels(index)
 const p=useMemo(()=>new URLSearchParams(loc.search),[loc.search]),q=p.get('q')??'',f=useMemo(()=>parseFilters(p),[p]),sort:Sort=p.get('sort')==='relevance'?'relevance':'latest'
 const id=p.get('job'), savedOnly=p.get('saved')==='1',panel=p.get('panel'),limit=limitFor(p)
 const [draft,setDraft]=useState<Filters>(f)
 const lastPanel=useRef<string|null>(null)
 useLayoutEffect(()=>{if(panel){lastPanel.current=panel;return}const previous=lastPanel.current;lastPanel.current=null;if(previous){const frame=requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>(previous==='filters'?'.jobs-filter-button':'.jobs-results-head button')?.focus({preventScroll:true}));return()=>cancelAnimationFrame(frame)}},[panel])
 const savedSet=useMemo(()=>new Set(saves.ids),[saves.ids])
 const rows=useMemo(()=>index.find(q,f,sort,savedOnly?savedSet:undefined),[index,q,f,sort,savedOnly,savedSet])
 const draftCount=useMemo(()=>index.find(q,draft,sort,savedOnly?savedSet:undefined).length,[index,q,draft,sort,savedOnly,savedSet])
 const active=filterCount(f)
 const resumed=useRef(false)
 useEffect(()=>{const pending=loc.state?.resumeJob;if(!resumed.current&&auth?.userId&&typeof pending==='string'&&index.rows.some(j=>j.job_key===pending)){resumed.current=true;if(!saves.ids.includes(pending))saves.toggle(pending)}},[auth?.userId,loc.state,index,saves])
 const update=(next:URLSearchParams,opts:{replace?:boolean;keep?:boolean;state?:unknown}={})=>{if(opts.keep)remember(loc.key);navigate('/jobs'+(next.size?'?'+next:''),{replace:opts.replace,state:opts.state??(opts.keep?{keepScroll:window.scrollY}:undefined)})}
 useLayoutEffect(()=>{if(panel)return;const top=loc.state?.keepScroll??(action==='POP'?restore(loc.key):0);window.scrollTo(0,top);const frame=requestAnimationFrame(()=>window.scrollTo(0,top));return()=>cancelAnimationFrame(frame)},[loc.key,action,panel])
 useEffect(()=>{if(id||panel)return;const listener=()=>remember(loc.key);window.addEventListener('scroll',listener,{passive:true});return()=>window.removeEventListener('scroll',listener)},[loc.key,id,panel])
 const open=(name:string)=>{setDraft(f);remember(loc.key);const next=new URLSearchParams(p);next.set('panel',name);update(next,{state:{modal:true,keepScroll:window.scrollY}})}
 const close=()=>{if(loc.state?.modal)navigate(-1);else{const next=new URLSearchParams(p);next.delete('panel');update(next,{replace:true,keep:true})}}
 function apply(next:URLSearchParams){next.delete('panel');next.delete('n');update(next,{replace:!!panel})}
 function change(f:Filters){apply(putFilters(new URLSearchParams(p),f))}
 function quick(d:Dimension,v:string){change({...f,[d]:f[d].includes(v)?f[d].filter(x=>x!==v):[...f[d],v]})}
 function detailHref(job:MarketJob){const next=new URLSearchParams(p);next.delete('panel');next.set('job',job.job_key);return '/jobs?'+next}
 function back(){if(loc.state?.fromJobs)navigate(-1);else{const next=new URLSearchParams(p);next.delete('job');update(next,{replace:true})}}
 if(id)return <Detail key={id} job={index.rows.find(j=>j.job_key===id)} index={index} saves={saves} onBack={back}/>
 return <div className="jobs-list">
 <header className="jobs-head"><div><h1>{t('nav.jobs')}</h1><p>{t('jobs.window')}</p></div><button aria-label={t('overview.saved')+' '+saves.ids.length} aria-pressed={savedOnly} onClick={()=>{const next=new URLSearchParams(p);if(savedOnly)next.delete('saved');else next.set('saved','1');apply(next)}}><Icon name="favorites"/>{saves.ids.length}</button></header>
 <Search q={q} submit={text=>{const next=new URLSearchParams(p);if(text)next.set('q',text);else next.delete('q');if(text&&!next.has('sort'))next.set('sort','relevance');apply(next)}}/>
 <div className="jobs-quick"><button className="jobs-filter-button" onClick={()=>open('filters')}>☷ {t('jobs.filters')}{active?' · '+active:''}</button>{index.options.area.includes('toronto_gta')&&<button aria-pressed={f.area.includes('toronto_gta')} onClick={()=>quick('area','toronto_gta')}>{label('area','toronto_gta')}</button>}{index.options.level.includes('internship')&&<button aria-pressed={f.level.includes('internship')} onClick={()=>quick('level','internship')}>{label('level','internship')}</button>}{index.options.level.includes('new_grad')&&<button aria-pressed={f.level.includes('new_grad')} onClick={()=>quick('level','new_grad')}>{label('level','new_grad')}</button>}</div>
 {active>0&&<div className="jobs-active">{dimensions.flatMap(d=>f[d].map(v=><button key={d+v} onClick={()=>quick(d,v)}>{label(d,v)} ×</button>))}{(['from','to'] as const).filter(k=>f[k]).map(k=><button key={k} onClick={()=>change({...f,[k]:''})}>{t(k==='from'?'jobs.from':'jobs.to')} {f[k]} ×</button>)}<button onClick={()=>change(emptyFilters())}>{t('jobs.reset')}</button></div>}
 <div className="jobs-results-head"><strong role="status">{t('jobs.count',{count:rows.length})}</strong><button onClick={()=>open('sort')}>{t(sort==='latest'?'jobs.latest':'jobs.relevance')}⌄</button></div>
 {savedOnly&&<p className="jobs-note">{t('jobs.savedLocal')}</p>}{savedOnly&&saves.ids.some(id=>!bundle.market_jobs.some(j=>j.job_key===id))&&<p className="jobs-note">{t('overview.noJob')}</p>}{saves.failure&&<p role="alert">{t('overview.noSave')}</p>}
 {rows.length?<div className="job-list-rows">{rows.slice(0,limit).map(j=><Card key={j.job_key} job={j} index={index} saves={saves} href={detailHref(j)} onOpen={()=>remember(loc.key)}/>)}</div>:<section className="jobs-empty"><Icon name="search"/><h2>{t('jobs.empty')}</h2><p>{t('jobs.emptyHelp')}</p><button onClick={()=>{const next=new URLSearchParams();if(savedOnly)next.set('saved','1');apply(next)}}>{t('jobs.reset')}</button></section>}
 {limit<rows.length&&<button className="jobs-more" onClick={()=>{const next=new URLSearchParams(p);next.set('n',String(limit+20));update(next,{replace:true,keep:true})}}>{t('overview.more')} · {Math.min(limit,rows.length)}/{rows.length}</button>}
 <p className="jobs-note jobs-foot">{t('market.defaultDateWindow')} · {index.window.postedFrom} – {index.window.postedTo} · {bundle.manifest.dataset_version}</p>
 {panel==='filters'&&<FilterSheet draft={draft} setDraft={setDraft} index={index} count={draftCount} close={close} apply={()=>change(draft)}/>}
 {panel==='sort'&&<SortSheet sort={sort} close={close} apply={v=>{const next=new URLSearchParams(p);next.set('sort',v);apply(next)}}/>}
 </div>
}
function SortSheet({sort,close,apply}:{sort:Sort;close:()=>void;apply:(s:Sort)=>void}){
 const {t}=useLanguage(),ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const dialog=ref.current;dialog?.showModal();const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{dialog?.close();document.body.style.overflow=old}},[])
 return <dialog ref={ref} className="jobs-dialog jobs-sort" aria-label={t('jobs.sort')} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.currentTarget===e.target)close()}}><header><h2>{t('jobs.sort')}</h2><button className="jobs-icon" onClick={close} aria-label={t('menu.close')}><Icon name="close"/></button></header>{(['latest','relevance'] as const).map(v=><button key={v} aria-pressed={sort===v} onClick={()=>apply(v)}>{t(v==='latest'?'jobs.latest':'jobs.relevance')} {v===sort?'✓':''}</button>)}</dialog>
}
export function JobsPage(){
 const {t}=useLanguage(),{config}=useDataVersion(),{phase,reload}=useMarketBundle(),loc=useLocation(),auth=useFavorites()
 usePageTitle(t(new URLSearchParams(loc.search).has('job')?'overview.details':'nav.jobs'))
 return <div className="jobs-page"><DatasetStatePanels phase={phase} onRetry={reload}/>{phase.phase==='ok'&&<Content key={(auth?.userId??(auth?'guest':'public'))+':'+phase.bundle.manifest.dataset_version} bundle={phase.bundle} demo={config.mode==='demo'||!!config.synthetic}/>}</div>
}
