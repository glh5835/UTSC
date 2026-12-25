import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { useAuth } from '../auth/AuthContext'
import { useProfile } from '../auth/useProfile'
import { useDataVersion } from '../data/DataVersionContext'
import { useLanguage } from '../i18n/LanguageContext'
import { createPlannerState, completedCourseCodes, removeCourse, type PlannerState } from '../features/planner/model'
import { clearAccountDraft, readAccountDraft, readSelectedAccountPlan, settleAccountSave, storeAccountDraft, storeSelectedAccountPlan } from '../features/planner/draft'
import { guestKey, encodeBackup, readGuest } from '../features/planner/guestPlanStorage'
import { Surface } from '../components/Surface'
import { PlanChanges } from '../features/planner/PlanChanges'
import { downloadPlans } from '../features/planner/downloadPlans'
import guestMessages from '../features/planner/guestPlanMessages'
import { removedCourses } from '../features/planner/guestTransfer'
import { GuestPlanner, PlannerWorkspace } from './PlannerWorkspace'
import { PlanHistory } from '../features/planner/PlanHistory'
import type { PlanVersion } from '../features/planner/planHistoryModel'
import { ACCOUNT_OPTION_LIMIT, PRIMARY, firstPlanDraft, type Candidate, type CloudPlan, type Handover } from '../features/planner/planSync'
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

type PlanWrite = 'save' | 'manage'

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
  const [active, setActive] = useState(() => readSelectedAccountPlan(user.id) ?? PRIMARY)
  const selectedTarget = useRef<CloudPlan | null>(null)
  const [draft, setDraftState] = useState<PlannerState | null>(null)
  const latestDraft = useRef<PlannerState | null>(null)
  function setDraft(next: PlannerState | null) {
    latestDraft.current = next
    setDraftState(next)
  }
  const [reset, setReset] = useState(0)
  const [load, setLoad] = useState<'loading'|'ready'|'failed'|'localOnly'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [operation, setOperation] = useState<PlanWrite | null>(null)
  const busy = operation !== null
  const [conflict, setConflict] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [comparing, setComparing] = useState(false)
  const [preferences, remember] = useState<ComparePreferences>()
  const [versions, setVersions] = useState<PlanVersion[]>([])
  const [historyStatus, setHistoryStatus] = useState<'idle'|'loading'|'historyError'|'restoreError'>('idle')
  const historyTicket = useRef(0)
  const writing = useRef<PlanWrite | null>(null)
  const mounted = useRef(false)
  const [confirmation, setConfirmation] = useState<'discard' | 'save' | 'review' | null>(null)
  const confirmDiscard = confirmation === 'discard'
  const main = rows[0]
  const extra = useMemo(() => schedules?.rows.slice(1) ?? [], [schedules])
  const selected = rows.find(r => r.id === active) ?? main
  const ready = load === 'ready' && profile.kind !== 'idle' && profile.kind !== 'loading' && profile.kind !== 'error'

  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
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
  function switchTo(row: CloudPlan, rememberSelection = true) {
    if (!mounted.current) return
    invalidateHistory()
    selectedTarget.current = row
    setActive(row.id)
    if (rememberSelection) storeSelectedAccountPlan(user.id, row.id)
    setConfirmation(null)
    setDraft(readAccountDraft(user.id, row.id, row.revision))
    setConflict(false)
    setReset(n => n + 1)
  }

  function continueGuestPlan(rows: CloudPlan[] | null) {
    if (!incoming || latestDraft.current) return
    const guest = firstPlanDraft(readGuest(guestKey(config.mode)), incoming, rows)
    if (!guest) return
    setIncoming(null)
    storeAccountDraft(user.id, PRIMARY, rows ? 0 : 'local', guest)
    setDraft(guest)
  }

  useEffect(() => {
    let cancelled = false
    setLoad('loading')
    void fetchPlans(user.id).then(next => {
      if (cancelled) return
      setSchedules(next)
      switchTo(next.rows.find(row => row.id === active) ?? next.rows[0], false)
      continueGuestPlan(next.rows)
      setFailure('')
      setLoad('ready')
      if (attempt) setNotice(m.refreshed)
    }).catch(err => {
      if (cancelled) return
      if (err instanceof PrimaryPlanUnavailable) {
        setDraft(readAccountDraft(user.id, PRIMARY, 'local'))
        continueGuestPlan(null)
        setLoad('localOnly')
      } else setLoad('failed')
    })
    return () => { cancelled = true }
  }, [user.id, attempt])

  if (load === 'loading' || profile.kind === 'idle' || profile.kind === 'loading') return <p role="status">{t('public.loading')}</p>
  if (load === 'failed' || profile.kind === 'error') return <div role="alert" className="panel panel-error">
    {t('plan.loadFailed')} <button type="button" onClick={() => profile.kind === 'error' ? window.location.reload() : setAttempt(n => n+1)}>{t('sample.retry')}</button>
  </div>
  const completed = profile.data.completed_course_ids
  if (load === 'localOnly') return <PlannerWorkspace state={draft ?? createPlannerState()} onChange={next => {
    storeAccountDraft(user.id, PRIMARY, 'local', next)
    setDraft(next)
  }}
    completedCourseIds={completed} saveControl={<span role="alert">{m.missing}</span>} />

  const title = extra.some(r => r.name.toLowerCase() === m.primary.toLowerCase()) ? m.primary + ' ★' : m.primary
  const plans = [{...main, name: title}, ...extra]
  const current = draft ?? selected.plan
  const historyAvailable = selected.id === PRIMARY ? schedules?.primaryHistoryAvailable : schedules?.optionHistoryAvailable
  const activeName = selected.id === PRIMARY ? title : selected.name
  const removed = removedCourses(selected.plan, current)
  const locked = !!draft || busy || conflict
  const blocked = conflict ? 'conflict' : busy ? 'busy' : draft ? 'unsaved' : undefined

  async function transaction(action: () => Promise<void>, kind: PlanWrite = 'manage') {
    if (writing.current || conflict) return false
    writing.current = kind
    setOperation(kind)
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
      writing.current = null
      setOperation(null)
    }
  }

  function replace(row: CloudPlan) {
    setRows(list => list.map(item => item.id === row.id ? row : item))
    switchTo(row)
  }

  async function importPlans(items: Candidate[]) {
    if (locked || !optionsAvailable || !items.length || items.length + extra.length > ACCOUNT_OPTION_LIMIT) return false
    return transaction(async () => {
      const inserted = await appendOptions(user.id, items.map(({name,plan,sourceKey}) => ({name,plan,source_key:sourceKey})))
      // Read back the server-assigned names and any concurrent imports. Keep the current selection.
      const fresh = await fetchPlans(user.id)
      setSchedules(fresh)
      switchTo(fresh.rows.find(row => row.id === selected.id) ?? fresh.rows[0])
      setNotice(m.imported(inserted.length) + (inserted.length ? ' ' + inserted.map(row => row.name).join(', ') : ''))
    })
  }

  function create(name:string, copy:boolean) {
    if (locked || !optionsAvailable) return
    const plan = copy ? current : {...current, terms:{}, program:'custom' as const, prefilled: undefined}
    void transaction(async () => {
      const [added] = await appendOptions(user.id,[{name,plan,source_key:null}])
      if (!added) throw new PlanConflict()
      setRows(list => [...list,added])
      switchTo(added)
    })
  }

  function save() {
    if (!draft && selected.revision) return
    void transaction(async () => {
      invalidateHistory()
      const row = await updatePlan(user.id, selected, { plan: current })
      settleAccountSave(user.id, selected.id, selected.revision, row.revision, current)
      if (!mounted.current) return
      selectedTarget.current = row
      setRows(list => list.map(item => item.id === row.id ? row : item))
      // The in-memory edit is authoritative even when session storage is full.
      if (latestDraft.current === current) setDraft(null)
    }, 'save')
  }

  function manage(name?:string) {
    if (locked || !optionsAvailable || selected.id === PRIMARY) return
    void transaction(async () => {
      if (name !== undefined) replace(await updatePlan(user.id,selected,{name}))
      else {
        await removeOption(user.id,selected)
        setRows(list => list.filter(item => item.id !== selected.id))
        switchTo(main)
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
    onEdit={id => { switchTo(rows.find(row => row.id === id) ?? main); setComparing(false); window.scrollTo(0,0) }} />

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
            clearAccountDraft(user.id, selected.id, selected.revision)
            if (conflict) setAttempt(n => n+1)
            else switchTo(selected)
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
    <div inert={operation === 'manage'}>
      <PlannerWorkspace planName={activeName} state={current} resetId={reset} completedCourseIds={completed}
        onChange={next => {
          const target = selectedTarget.current
          if (writing.current === 'manage' || !target || target.id !== selected.id) return
          storeAccountDraft(user.id, target.id, target.revision, next)
          setDraft(next)
          setNotice('')
          setFailure('')
        }}
        optionsBar={optionsAvailable && <>
          <PlanOptionsBar plans={plans} activeId={selected.id} busy={locked} maxPlans={ACCOUNT_OPTION_LIMIT+1}
            protectedId={PRIMARY} onSwitch={id => {
              const row = rows.find(item => item.id === id)
              if (locked || !row) return
              switchTo(row)
              setNotice('')
              setFailure('')
            }}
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
