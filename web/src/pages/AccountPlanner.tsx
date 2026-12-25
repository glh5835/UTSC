import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { useAuth } from '../auth/AuthContext'
import { useProfile } from '../auth/useProfile'
import { useLanguage } from '../i18n/LanguageContext'
import { getSupabase } from '../lib/supabase'
import { createPlannerState, parsePlannerState, type PlannerState } from '../features/planner/model'
import { clearAccountDraft, clearGuestDraft, readAccountDraft, storeAccountDraft } from '../features/planner/draft'
import { GuestPlanner, PlannerWorkspace } from './PlannerWorkspace'

export function AccountPlanner({ onHandover }: { onHandover: (draft: PlannerState) => void }) {
  const { phase } = useAuth()
  const { t } = useLanguage()
  if (phase.kind === 'loading') return <p role="status">{t('account.loadingSession')}</p>
  if (phase.kind !== 'signedIn') return <GuestPlanner onHandover={phase.kind === 'signedOut' ? onHandover : undefined} />
  return <StudentPlan key={phase.user.id} user={phase.user} />
}

type SavedPlan = { plan: PlannerState; revision: number }

function StudentPlan({ user }: { user: User }) {
  const { t } = useLanguage()
  const { phase: profile } = useProfile(user)
  const location = useLocation()
  const navigate = useNavigate()
  const [guest, setGuest] = useState(() => location.state?.planOwner === user.id
    ? parsePlannerState(location.state.plannerDraft) : null)
  const [snapshot, setSnapshot] = useState<SavedPlan | null>(null)
  const [draft, setDraft] = useState<PlannerState | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'conflict' | 'failed' | 'unreadable' | 'localOnly'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (location.state?.planOwner) navigate('/planner', { replace: true, state: null })
  }, [location.state, navigate])

  useEffect(() => {
    let active = true
    async function load() {
      setStatus('loading')
      const { data, error } = await getSupabase()!.from('course_plans')
        .select('plan, revision').eq('user_id', user.id).maybeSingle()
      if (!active) return
      const plan = data ? parsePlannerState(data.plan) : createPlannerState()
      // Website and database releases are independent. Only a missing table
      // allows a temporary draft. Never treat a failed read as an empty plan.
      const missingTable = error?.code === 'PGRST205' || error?.code === '42P01'
      if ((error && !missingTable) || !plan) return setStatus('unreadable')
      const revision = data?.revision ?? 0
      setSnapshot({ plan, revision })
      // With nothing saved yet there is nothing to overwrite, so a guest's
      // handover opens directly. It still needs an explicit Save.
      if (guest && !data) {
        storeAccountDraft(user.id, revision, guest)
        clearGuestDraft()
        setDraft(guest)
        setGuest(null)
      } else setDraft(readAccountDraft(user.id, revision))
      setStatus(missingTable ? 'localOnly' : 'ready')
    }
    void load().catch(() => { if (active) setStatus('unreadable') })
    return () => { active = false }
  }, [user.id, attempt])

  if (status === 'loading' || profile.kind === 'idle' || profile.kind === 'loading') {
    return <p role="status">{t('public.loading')}</p>
  }
  if (!snapshot || status === 'unreadable' || profile.kind === 'error') {
    return <div role="alert" className="panel panel-error">{t('plan.loadFailed')}{' '}
      <button type="button" onClick={() => profile.kind === 'error' ? window.location.reload() : setAttempt(n => n + 1)}>
        {t('sample.retry')}
      </button>
    </div>
  }

  function edit(plan: PlannerState, revision: number) {
    setDraft(plan)
    storeAccountDraft(user.id, revision, plan)
  }

  // Never overwrite a plan saved from another tab. Only the explicit Save
  // action persists the draft. A guest handover stays separate until chosen.
  async function save(plan: PlannerState, revision: number) {
    setStatus('saving')
    try {
      const table = getSupabase()!.from('course_plans')
      const write = revision === 0
        ? table.insert({ user_id: user.id, plan })
        : table.update({ plan, revision: revision + 1 }).eq('user_id', user.id).eq('revision', revision)
      const { data, error } = await write.select('revision').maybeSingle()
      if (error) return setStatus(error.code === '23505' ? 'conflict' : 'failed')
      if (!data) return setStatus('conflict')
      setSnapshot({ plan, revision: data.revision })
      setDraft(latest => {
        if (latest && latest !== plan) {
          storeAccountDraft(user.id, data.revision, latest)
          return latest
        }
        clearAccountDraft(user.id)
        return null
      })
      setStatus('ready')
    } catch {
      setStatus('failed')
    }
  }

  const current = draft ?? snapshot.plan
  return <>
    {guest && <div className="plan-save panel">
      <span>{t('plan.transfer')}</span>
      <button type="button" onClick={() => { edit(guest, snapshot.revision); clearGuestDraft(); setGuest(null) }}>{t('plan.import')}</button>
      <button type="button" onClick={() => { clearGuestDraft(); setGuest(null) }}>{t('a3.common.cancel')}</button>
    </div>}
    <PlannerWorkspace state={current} completedCourseIds={profile.data.completed_course_ids}
      onChange={next => { edit(next, snapshot.revision); if (status === 'failed') setStatus('ready') }}
      saveControl={status === 'localOnly' ? <span role="status">{t('plan.localOnly')}</span> : <div className="plan-save">
        <button type="button" disabled={status === 'saving' || status === 'conflict' || (!draft && !!snapshot.revision)}
          onClick={() => void save(current, snapshot.revision)}>{t(status === 'saving' ? 'account.working' : 'plan.save')}</button>
        {status === 'conflict' ? <>
          <span role="alert">{t('plan.conflict')}</span>
          <button type="button" onClick={() => { clearAccountDraft(user.id); setAttempt(n => n + 1) }}>{t('plan.reload')}</button>
        </> : status === 'failed' ? <span role="alert">{t('plan.saveFailed')}</span>
          : <span role="status">{t(draft ? 'plan.unsaved' : snapshot.revision ? 'plan.saved' : 'plan.new')}</span>}
      </div>} />
  </>
}
