import { useRef, useState } from 'react'
import { readTabSnapshotSaves } from '../../data/tabSnapshotSaves'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import type { MarketJob } from '../../data/types'
import { labelFor, CAREER_LEVEL_LABELS, DATE_PRECISION_LABELS, MARKET_AREA_LABELS, ROLE_LABELS } from '../../data/labels'
import { knownPostedDate } from '../market/criteria'
import { skillsOf, sourceLink, type OverviewData } from './model'

export function useTabSaves(scopeVersion: string, migrate = false) {
  const key = 'utsc.overview.tab.' + scopeVersion
  const [failure, setFailure] = useState(false)
  const [ids,setIds] = useState<string[]>(() => {
    try {
      if (migrate) return readTabSnapshotSaves(sessionStorage, scopeVersion)
      const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]')
      return Array.isArray(value) ? value.filter(id => typeof id === 'string') : []
    } catch { return [] }
  })
  const current = useRef(ids)
  function toggle(id: string) {
    const previous = current.current
    const next = previous.includes(id) ? previous.filter(v => v !== id) : [...previous,id]
    try {
      sessionStorage.setItem(key,JSON.stringify(next))
      current.current=next
      setIds(next)
      setFailure(false)
    } catch { setFailure(true) }
  }
  return { ids,toggle,failure }
}

type Props = { data: OverviewData; demo: boolean; saves: ReturnType<typeof useTabSaves> }

function Job({ job, detail = false, data, demo, saves }: Props & {job: MarketJob; detail?: boolean}) {
  const { t,lang } = useLanguage()
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  params.set('job',job.job_key)
  const saved = saves.ids.includes(job.job_key)
  const company = job.employer_name || t('overview.company')
  const postedDate = knownPostedDate(job)
  const skills = skillsOf(job)
  const href = demo ? null : sourceLink(job.source_url)
  return <article className="ov-job">
    <div className="ov-company">
      <span aria-hidden="true">{company.trim().split(/\s+/).slice(0,2).map(word => Array.from(word)[0]).join('').toUpperCase()}</span>
      <span>{company}</span>
      <button type="button" aria-pressed={saved} aria-label={t(saved ? 'overview.unsave' : 'overview.save')+' · '+job.job_title}
        title={t(saved ? 'overview.unsave' : 'overview.save')} onClick={() => saves.toggle(job.job_key)}>
        <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"
          fill={saved ? 'currentColor' : 'none'} aria-hidden="true"><path d="M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-5z"/></svg>
      </button>
    </div>
    <h3>{detail ? job.job_title : <Link to={'/jobs?'+params} state={{overview:true}}>{job.job_title}</Link>}</h3>
    <p>{labelFor(MARKET_AREA_LABELS,job.market_area,lang)} · {labelFor(CAREER_LEVEL_LABELS,job.career_level,lang)}</p>
    <div className="ov-tags">{skills.slice(0,detail ? skills.length : 3).map(id => detail
      ? <Link key={id} to={'/resources?'+new URLSearchParams({q:data.skillName(id)})}>{data.skillName(id)} ↗</Link>
      : <span key={id}>{data.skillName(id)}</span>)}</div>
    <p className="ov-date">{t('overview.posted')} · {postedDate
      ? <time dateTime={postedDate}>{postedDate}</time>
      : labelFor(DATE_PRECISION_LABELS, 'unknown', lang)}</p>
    {detail && <>
      <p>{labelFor(ROLE_LABELS,job.role_id!,lang)}</p>
      <p>{t('overview.seen')} · {new Date(job.first_seen_at).toISOString().slice(0,10)} UTC</p>
      <p>{t(demo ? 'overview.example' : 'overview.availability')}</p>
      {href && <a className="ov-source" href={href} target="_blank" rel="noopener noreferrer">{t('overview.source')} ↗</a>}
    </>}
  </article>
}

export function Jobs(props: Props) {
  const { data, saves } = props
  const { t } = useLanguage()
  const loc = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(loc.search)
  const q = params.get('q') ?? ''
  const results = params.has('jobs')
  const savedOnly = params.get('jobs') === 'saved'
  const id = params.get('job')
  const job = id ? data.listings.find(j => j.job_key === id) : null
  const rows = savedOnly ? data.listings.filter(j => saves.ids.includes(j.job_key)) : results ? data.find(q) : data.featured
  const [limit,setLimit] = useState(20)
  const savedCount = data.listings.filter(j => saves.ids.includes(j.job_key)).length
  return <section className="ov-jobs">
    {id ? <>
      <button className="ov-back" onClick={() => loc.state?.overview ? navigate(-1) : navigate('/',{replace:true})}>← {t('overview.back')}</button>
      <h2>{t('overview.details')}</h2>
      {job ? <Job {...props} job={job} detail/> : <p>{t('overview.noJob')}</p>}
    </> : <>
      <div className="ov-line"><h2>{t(savedOnly ? 'overview.saved' : results ? 'overview.jobs' : 'overview.featured')}</h2>
        {results ? <Link to="/">{t('nav.home')} →</Link> : <Link to="/jobs">{t('overview.all')} →</Link>}
      </div>
      <div className="ov-list-meta"><span>{results ? rows.length+' '+t('overview.matches') : t('overview.recent')}</span>
        {!savedOnly && <Link to="/jobs?saved=1" title={t('overview.local')}>{t('overview.saved')} · {savedCount}</Link>}</div>
      {rows.length === 0 && <p>{t('overview.none')} {data.listings.length > 0 && <Link to="/jobs">{t('overview.all')}</Link>}</p>}
      {rows.slice(0,limit).map(item => <Job key={item.job_key} job={item} {...props}/>)}
      {rows.length > limit && <button onClick={() => setLimit(rows.length)}>{t('overview.more')} ({rows.length})</button>}
    </>}
    <p role="status" className="ov-meta">{t(saves.failure ? 'overview.noSave' : 'overview.local')}</p>
  </section>
}
