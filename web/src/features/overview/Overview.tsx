import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { PocketHome, Icon } from '../../components/Pocket'
import { useDataVersion } from '../../data/DataVersionContext'
import type { UtscBundle } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { usePageTitle } from '../../usePageTitle'
import { DatasetStatePanels, useMarketBundle } from '../market/useMarketBundle'
import { DigestEntry } from '../market/DigestPage'
import { weeklyStrings } from '../email/weeklyStrings'
import { overview } from './model'
import { Market, Week } from './Market'
import { Jobs, useTabSaves } from './Jobs'
import './overview.css'

function Search({ initial }: { initial: string }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [value,setValue] = useState(initial)
  const [editing,setEditing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function cancel() {
    setValue(initial)
    setEditing(false)
    input.current?.blur()
  }
  return <form className="ov-search" role="search" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setEditing(false)
  }} onSubmit={e => {
    e.preventDefault()
    input.current?.blur()
    setEditing(false)
    const q = value.trim()
    navigate('/jobs'+(q ? '?'+new URLSearchParams({q,sort:'relevance'}) : ''))
  }}>
    <Icon name="search"/>
    <input type="search" enterKeyHint="search" ref={input} value={value} aria-label={t('overview.search')}
      placeholder={t('overview.search')} onChange={e => setValue(e.target.value)} onFocus={() => setEditing(true)}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); cancel() } }}/>
    {value && <button className="ov-clear" type="button" aria-label={t('overview.clear')}
      onClick={() => { setValue(''); input.current?.focus() }}><Icon name="close"/></button>}
    <button type="submit" aria-label={t('overview.search')}><Icon name="arrow"/></button>
    {editing && <button type="button" className="ov-cancel" onMouseDown={e => e.preventDefault()} onClick={cancel}>{t('overview.cancel')}</button>}
  </form>
}

function Weekly() {
  const { t, lang } = useLanguage()
  return <aside className="ov-weekly"><h2>Career Navigator Weekly</h2><p>{t('overview.weekly')}</p>
    <Link to="/me/email">{t('my.email')} <Icon name="next" /></Link>
    <Link to="/weekly">{weeklyStrings[lang].openPreview} <Icon name="next" /></Link>
  </aside>
}

function Content({ bundle, demo, scope }: { bundle: UtscBundle; demo: boolean; scope: string }) {
  const { t } = useLanguage()
  const data = useMemo(() => overview(bundle,demo),[bundle,demo])
  const saves = useTabSaves(scope + '.' + bundle.manifest.dataset_version, !demo)
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  const home = !params.has('job') && !params.has('jobs')
  if (!data) return <p role="alert">{t('market.failedRefusal')}</p>
  return <>
    {bundle.manifest.run_status === 'partial' && <p role="note">{t('market.partialBanner')}</p>}
    {home && <Week data={data} demo={demo}/>}
    <div className={home ? 'ov-columns' : 'ov-results'}>
      <Jobs saves={saves} data={data} demo={demo}/>
      {home && <Market data={data} bundle={bundle}/>}
    </div>
  </>
}

export function Overview({ scope = 'public' }: { scope?: string }) {
  const { t } = useLanguage()
  const { config } = useDataVersion()
  const { phase,reload,stale } = useMarketBundle()
  const { key,search } = useLocation()
  const action = useNavigationType()
  const positions = useRef(new Map<string,number>())
  const params = new URLSearchParams(search)
  const detail = params.has('job')
  const home = !detail && !params.has('jobs')
  usePageTitle(t(home ? 'nav.home' : detail ? 'overview.details' : 'overview.jobs'))
  useLayoutEffect(() => {
    const top = action === 'POP' ? positions.current.get(key) ?? 0 : 0
    window.scrollTo(0,top)
    const remember = () => positions.current.set(key,window.scrollY)
    window.addEventListener('scroll',remember,{passive:true})
    return () => window.removeEventListener('scroll',remember)
  },[key,action])
  if (!home) { const next = new URLSearchParams(search); if(next.get('jobs')==='saved')next.set('saved','1');next.delete('jobs');return <Navigate replace to={'/jobs'+(next.size?'?'+next:'')}/> }
  const demo = config.mode === 'demo' || !!config.synthetic
  return <div className="overview">
    {!detail && <PocketHome search={<Search key={key} initial={params.get('q') ?? ''}/>}/>}
    <DigestEntry bundle={phase.phase === 'ok' ? phase.bundle : null}/>
    {stale?.stale && <p className="ov-caution">{t('overview.older')} · {stale.ageDays} d</p>}
    <div className={phase.phase === 'loading' ? 'ov-wait' : undefined}>
      <DatasetStatePanels phase={phase} onRetry={reload}/>
      {phase.phase === 'ok' && <Content key={scope + ':' + phase.bundle.manifest.dataset_version} scope={scope} bundle={phase.bundle} demo={demo}/>}
    </div>
    {home && <>
      <Weekly/>
      <details className="ov-fold"><summary>{t('public.home.scopeTitle')}</summary>
        {demo && <p>{t('public.home.scope')}</p>}
        <p>{t('public.home.accounts')}</p>
        {config.mode === 'published' ? <Link to="/me">{t('nav.me')}</Link> : <p>{t('public.home.localPreferences')}</p>}
      </details>
    </>}
  </div>
}
