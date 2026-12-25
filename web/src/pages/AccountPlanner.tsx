import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { useAuth } from '../auth/AuthContext'
import { useProfile } from '../auth/useProfile'
import { useDataVersion } from '../data/DataVersionContext'
import { useLanguage } from '../i18n/LanguageContext'
import { createPlannerState, completedCourseCodes, removeCourse, type PlannerState } from '../features/planner/model'
import { guestKey, encodeBackup } from '../features/planner/guestPlanStorage'
import { Surface } from '../components/Surface'
import { PlanChanges } from '../features/planner/PlanChanges'
import { downloadPlans } from '../features/planner/downloadPlans'
import guestMessages from '../features/planner/guestPlanMessages'
import { removedCourses } from '../features/planner/guestTransfer'
import { GuestPlanner, PlannerWorkspace } from './PlannerWorkspace'
import { PlanHistory } from '../features/planner/PlanHistory'
import type { PlanVersion } from '../features/planner/planHistoryModel'
import { ACCOUNT_OPTION_LIMIT, PRIMARY, type Candidate, type CloudPlan, type Handover } from '../features/planner/planSync'
import { fetchPlans, appendOptions, updatePlan, removeOption, fetchVersions, restorePlan, PlanConflict, PrimaryPlanUnavailable, type AccountSchedules } from '../features/planner/cloudPlanStore'
import { PlanOptionsBar } from '../features/planner/PlanOptionsBar'
import { PlanComparison, type ComparePreferences } from '../features/planner/PlanComparison'
import { AccountImports } from '../features/planner/AccountImports'
import messages from '../features/planner/accountPlanMessages'

export function AccountPlanner({ onHandover, handover }: {
  onHandover: (value: Handover) => void; handover: Handover | null
}) {
  const { phase } = useAuth()
  const { t } = useLanguage()
  if (phase.kind === 'loading') return <p role="status">{t('account.loadingSession')}</p>
  if (phase.kind !== 'signedIn') return <GuestPlanner onHandover={phase.kind === 'signedOut' ? onHandover : undefined} />
  return <StudentPlan key={phase.user.id} user={phase.user} handover={handover} />
}

function StudentPlan({ user, handover }: { user: User; handover: Handover | null }) {
  const { t, lang } = useLanguage()
  const m = messages[lang]
  const { config } = useDataVersion()
  const { phase: profile } = useProfile(user)
  const location = useLocation()
  const navigate = useNavigate()
  const [incoming, setIncoming] = useState(handover)
  const [schedules, setSchedules] = useState<AccountSchedules | null>(null)
  const rows = schedules?.rows ?? []
  const optionsAvailable = !!schedules?.optionsAvailable
  function setRows(change: (rows: CloudPlan[]) => CloudPlan[]) {
    setSchedules(prev => prev && { ...prev, rows: change(prev.rows) })
  }
  const [active, setActive] = useState(PRIMARY)
  const [draft, setDraft] = useState<PlannerState | null>(null)
  const [reset, setReset] = useState(0)
  const [load, setLoad] = useState<'loading'|'ready'|'failed'|'localOnly'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [comparing, setComparing] = useState(false)
  const [preferences, remember] = useState<ComparePreferences>()
  const [versions, setVersions] = useState<PlanVersion[]>([])
  const [historyStatus, setHistoryStatus] = useState<'idle'|'loading'|'historyError'|'restoreError'>('idle')
  const historyTicket = useRef(0)
  const writing = useRef(false)
  const [confirmation, setConfirmation] = useState<'discard' | 'save' | 'review' | null>(null)
  const confirmDiscard = confirmation === 'discard'
  const main = rows[0]
  const extra = useMemo(() => schedules?.rows.slice(1) ?? [], [schedules])
  const selected = rows.find(r => r.id === active) ?? main
  const ready = load === 'ready' && profile.kind !== 'idle' && profile.kind !== 'loading' && profile.kind !== 'error'

  useEffect(() => {
    if (location.state?.planOwner) navigate('/planner', { replace:true, state:null })
  }, [location.state, navigate])
  useEffect(() => {
    // The import panel consumes the in-memory handover once. Never persist it in browser history.
    if (ready && optionsAvailable) setIncoming(null)
  }, [ready, optionsAvailable])

  function invalidateHistory() {
    historyTicket.current++
    setVersions([])
    setHistoryStatus('idle')
  }
  function switchTo(id: string) {
    invalidateHistory()
    setActive(id)
    setConfirmation(null)
    setDraft(null)
    setConflict(false)
    setReset(n => n + 1)
  }

  useEffect(() => {
    let cancelled = false
    setLoad('loading')
    void fetchPlans(user.id).then(next => {
      if (cancelled) return
      setSchedules(next)
      setActive(id => next.rows.some(row => row.id === id) ? id : PRIMARY)
      setDraft(null)
      setConflict(false)
      setFailure('')
      invalidateHistory()
      setLoad('ready')
      setReset(n => n + 1)
      if (attempt) setNotice(m.refreshed)
    }).catch(err => {
      if (!cancelled) setLoad(err instanceof PrimaryPlanUnavailable ? 'localOnly' : 'failed')
    })
    return () => { cancelled = true }
  }, [user.id, attempt])

  if (load === 'loading' || profile.kind === 'idle' || profile.kind === 'loading') return <p role="status">{t('public.loading')}</p>
  if (load === 'failed' || profile.kind === 'error') return <div role="alert" className="panel panel-error">
    {t('plan.loadFailed')} <button type="button" onClick={() => profile.kind === 'error' ? window.location.reload() : setAttempt(n => n+1)}>{t('sample.retry')}</button>
  </div>
  const completed = profile.data.completed_course_ids
  if (load === 'localOnly') return <PlannerWorkspace state={draft ?? createPlannerState()} onChange={setDraft}
    completedCourseIds={completed} saveControl={<span role="alert">{m.missing}</span>} />

  const title = extra.some(r => r.name.toLowerCase() === m.primary.toLowerCase()) ? m.primary + ' ★' : m.primary
  const plans = [{...main, name: title}, ...extra]
  const current = draft ?? selected.plan
  const historyAvailable = selected.id === PRIMARY ? schedules?.primaryHistoryAvailable : schedules?.optionHistoryAvailable
  const activeName = selected.id === PRIMARY ? title : selected.name
  const removed = removedCourses(selected.plan, current)
  const locked = !!draft || busy || conflict
  const blocked = conflict ? 'conflict' : busy ? 'busy' : draft ? 'unsaved' : undefined

  async function transaction(action: () => Promise<void>) {
    if (writing.current || conflict) return false
    writing.current = true
    setBusy(true)
    setNotice('')
    setFailure('')
    try {
      await action()
      return true
    } catch (err) {
      const code = (err as {code?: string})?.code
      if (err instanceof PlanConflict) setConflict(true)
      else setFailure(code === 'P0001' ? m.limit : code === '23505' ? m.duplicate : m.fail)
      return false
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  function replace(row: CloudPlan) {
    setRows(list => list.map(item => item.id === row.id ? row : item))
    switchTo(row.id)
  }

  async function importPlans(items: Candidate[]) {
    if (locked || !optionsAvailable || !items.length || items.length + extra.length > ACCOUNT_OPTION_LIMIT) return false
    return transaction(async () => {
      const inserted = await appendOptions(user.id, items.map(({name,plan,sourceKey}) => ({name,plan,source_key:sourceKey})))
      // Read back the server-assigned names and any concurrent imports. Keep the current selection.
      const fresh = await fetchPlans(user.id)
      setSchedules(fresh)
      switchTo(fresh.rows.some(r => r.id === selected.id) ? selected.id : PRIMARY)
      setNotice(m.imported(inserted.length) + (inserted.length ? ' ' + inserted.map(row => row.name).join(', ') : ''))
    })
  }

  function create(name:string, copy:boolean) {
    if (locked || !optionsAvailable) return
    const plan = copy ? current : {...current, terms:{}, program:'custom' as const}
    void transaction(async () => {
      const [added] = await appendOptions(user.id,[{name,plan,source_key:null}])
      if (!added) throw new PlanConflict()
      setRows(list => [...list,added])
      switchTo(added.id)
    })
  }

  function save() {
    if (!draft && selected.revision) return
    void transaction(async () => replace(await updatePlan(user.id,selected,{plan:current})))
  }

  function manage(name?:string) {
    if (locked || !optionsAvailable || selected.id === PRIMARY) return
    void transaction(async () => {
      if (name !== undefined) replace(await updatePlan(user.id,selected,{name}))
      else {
        await removeOption(user.id,selected)
        setRows(list => list.filter(item => item.id !== selected.id))
        switchTo(PRIMARY)
      }
    })
  }

  async function loadHistory() {
    if (!historyAvailable || busy || !selected.revision) return
    const ticket = ++historyTicket.current
    setHistoryStatus('loading')
    setVersions([])
    try {
      const history = await fetchVersions(user.id,selected)
      if (ticket === historyTicket.current) {
        setVersions(history)
        setHistoryStatus('idle')
      }
    } catch (err) {
      if (ticket !== historyTicket.current) return
      if (err instanceof PlanConflict) setConflict(true)
      setHistoryStatus(err instanceof PlanConflict ? 'idle' : 'historyError')
    }
  }

  async function restore(target: PlanVersion) {
    if (!historyAvailable || locked || historyStatus !== 'idle' || !versions.includes(target)) return false
    const done = await transaction(async () => replace(await restorePlan(user.id,selected,target.revision)))
    if (!done) setHistoryStatus('restoreError')
    return done
  }

  if (comparing) return <PlanComparison activeId={selected.id} preferences={preferences} remember={remember}
    plans={plans.map(item => {
      const all = completedCourseCodes(item.plan, completed)
      return {...item,plan:{...all.reduce(removeCourse,item.plan),completed:all}}
    })}
    onEdit={id => { switchTo(id); setComparing(false); window.scrollTo(0,0) }} />

  return <>
    <div className="plan-save">
      <button type="button" className="link-button" disabled={locked} onClick={() => setAttempt(n => n+1)}>{m.reload}</button>
      {draft && !conflict && <span>{m.changed}</span>}
      {notice && <span role="status">{notice}</span>}
      {failure && <span role="alert">{failure}</span>}
    </div>
    {optionsAvailable ? <AccountImports storageKey={guestKey(config.mode)} email={user.email ?? user.id} handover={incoming} failure={failure}
      primary={main.plan} options={extra} completed={completed} busy={busy} disabled={!!draft || conflict} onImport={importPlans} />
      : <p className="banner banner-warn" role="status">{m.noOptions}</p>}
    {confirmation === 'review' && <ConflictReview owner={user.id} account={user.email ?? user.id} item={selected}
      name={activeName} current={current} onDismiss={() => setConfirmation(null)} />}
    {(confirmation === 'save' || confirmDiscard) && <Surface kind="confirm" title={confirmDiscard ? m.undo : m.confirm}
      subtitle={<>{m.account} · {user.email ?? user.id} / <strong>{activeName}</strong></>}
      onDismiss={() => setConfirmation(null)} dismissible={!busy}
      footer={<div className="planner-step-actions">
        <button type="button" className="planner-button" onClick={() => setConfirmation(null)}>{m.back}</button>
        <button type="button" className="planner-button planner-primary" disabled={busy} onClick={() => {
          setConfirmation(null)
          if (confirmDiscard) {
            if (conflict) setAttempt(n => n+1)
            else switchTo(selected.id)
          } else save()
        }}>{confirmDiscard ? m.undo : m.confirm}</button>
      </div>}>
      <div className="planner-account-change">
        <p>{confirmDiscard ? m.undoHint : historyAvailable ? m.replaced : m.noHistory}</p>
        {!confirmDiscard && <PlanChanges current={selected.plan} target={current} />}
        {confirmDiscard && !conflict && <PlanChanges current={current} target={selected.plan} />}
        {confirmDiscard && conflict && <p>{m.stale}</p>}
      </div>
    </Surface>}
    <div inert={busy}>
      <PlannerWorkspace planName={activeName} state={current} resetId={reset} completedCourseIds={completed}
        onChange={next => { if (!writing.current) {setDraft(next);setNotice('');setFailure('')} }}
        optionsBar={optionsAvailable && <>
          <PlanOptionsBar plans={plans} activeId={selected.id} busy={locked} maxPlans={ACCOUNT_OPTION_LIMIT+1}
            protectedId={PRIMARY} onSwitch={id => {switchTo(id);setNotice('');setFailure('')}}
            onCreate={create} onDelete={() => manage()} onRename={manage}
            onCompare={() => { setComparing(true); window.scrollTo(0,0) }} />
          <p className="planner-help planner-no-print">{m.hint}</p>
        </>}
        saveControl={<div className="plan-save">
          {historyAvailable ? <PlanHistory key={selected.id} mode="account" planName={activeName} account={user.email ?? user.id} current={current} revision={selected.revision} versions={versions}
            blocked={blocked} onOpen={loadHistory} onRestore={restore} loading={historyStatus === 'loading'}
            error={historyStatus === 'historyError' || historyStatus === 'restoreError' ? m[historyStatus] : undefined} />
            : <span role="status">{m.noHistory}</span>}
          <button type="button" disabled={busy || conflict || (!draft && !!selected.revision)}
            onClick={() => {
              if (selected.revision && (!historyAvailable || removed.length)) setConfirmation('save')
              else save()
            }}>{busy ? m.busy : t('plan.save')}</button>
          {draft && <button type="button" disabled={busy} onClick={() => setConfirmation('discard')}>{m.undo}</button>}
          {conflict ? <>
            <span role="alert">{m.stale}</span>
            {draft && <button type="button" onClick={() => setConfirmation('review')}>{m.review}</button>}
            {!draft && <button type="button" onClick={() => setAttempt(n => n+1)}>{t('plan.reload')}</button>}
          </> : <span role="status">{draft ? t('plan.unsaved') : selected.revision ? m.saved : t('plan.new')}</span>}
        </div>} />
    </div>
  </>
}

// Checking a newer account revision is read-only. The current draft remains mounted and editable on return.
function ConflictReview({ owner, account, item, name, current, onDismiss }: {
  owner: string; account: string; item: CloudPlan; name: string; current: PlannerState; onDismiss: () => void
}) {
  const { lang, t } = useLanguage()
  const m = messages[lang]
  const [latest, setLatest] = useState<CloudPlan | 'loading' | 'failed' | 'missing'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    setLatest('loading')
    void fetchPlans(owner).then(({ rows, optionsAvailable }) => {
      if (active) setLatest(item.id !== PRIMARY && !optionsAvailable ? 'failed' : rows.find(row => row.id === item.id) ?? 'missing')
    }).catch(() => { if (active) setLatest('failed') })
    return () => { active = false }
  }, [owner, item.id, attempt])
  return <Surface kind="task" title={m.review} subtitle={<>{account} · <strong>{name}</strong></>} onDismiss={onDismiss}
    footer={<div className="planner-step-actions">
      <button type="button" className="planner-button" onClick={onDismiss}>{m.current}</button>
      <button type="button" className="planner-button planner-primary" onClick={() => {
        setError(false)
        try { downloadPlans(encodeBackup(current)) } catch { setError(true) }
      }}>{m.export}</button>
    </div>}>
    <div className="planner-account-change">
      <p>{m.compareHint}</p>
      {error && <p role="alert">{guestMessages[lang].exportError}</p>}
      {latest === 'loading' ? <p role="status">{t('public.loading')}</p>
        : latest === 'failed' ? <p role="alert">{t('plan.loadFailed')} <button type="button" onClick={() => setAttempt(n => n + 1)}>{t('sample.retry')}</button></p>
        : latest === 'missing' ? <p role="alert">{m.lost}</p>
        : <><p>{latest.name || m.primary} · v{item.revision} → v{latest.revision}</p>
            <PlanChanges current={current} target={latest.plan} /></>}
    </div>
  </Surface>
}
