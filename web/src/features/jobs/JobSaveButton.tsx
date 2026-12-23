import { useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { useFavorites } from '../favorites/FavoritesContext'
import { Icon } from '../../components/Pocket'
import type { useTabSaves } from '../overview/Jobs'

export function JobSaveButton({id,title,saves}:{id:string;title:string;saves:ReturnType<typeof useTabSaves>}){
 const {t}=useLanguage(), auth=useFavorites(), loc=useLocation(), dialog=useRef<HTMLDialogElement>(null)
 const saved=saves.ids.includes(id), last=useRef(0)
 function toggle(){const now=Date.now();if(now-last.current<250)return;last.current=now;saves.toggle(id)}
 const localConsent=()=>{try{return sessionStorage.getItem('utsc.jobs.localConsent')==='yes'}catch{return false}}
 function click(){if(saved||auth?.userId||localConsent())toggle();else dialog.current?.showModal()}
 function local(){try{sessionStorage.setItem('utsc.jobs.localConsent','yes')}catch{/* storage error reported by toggle */}toggle();dialog.current?.close()}
 return <>
 <button type="button" className="job-save" aria-pressed={saved} aria-label={t(saved?'overview.unsave':'overview.save')+' · '+title} title={t(saved?'overview.unsave':'overview.save')} onClick={click}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill={saved?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-5z"/></svg></button>
 <dialog ref={dialog} className="jobs-dialog job-save-guide" aria-label={t('jobs.saveTitle')} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
 <header><h2>{t('jobs.saveTitle')}</h2><button type="button" className="jobs-icon" aria-label={t('menu.close')} onClick={()=>dialog.current?.close()}><Icon name="close"/></button></header>
 <p>{t('jobs.saveExplanation')}</p>
 {auth&&!auth.userId&&<Link className="jobs-primary" to="/account" state={{jobReturn:loc.pathname+loc.search,pendingJob:id}} onClick={()=>dialog.current?.close()}>{t(auth.configured?'fav.signIn':'nav.account')}</Link>}
 <button type="button" className="jobs-primary" onClick={local}>{t('jobs.saveLocal')}</button>
 <button type="button" onClick={()=>dialog.current?.close()}>{t('overview.cancel')}</button>
 </dialog>
 </>
}
