import type { ComponentProps } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDataVersion } from '../data/DataVersionContext'
import { useLanguage } from '../i18n/LanguageContext'
import { DatasetStatePanels } from '../features/market/useMarketBundle'
import { useCourseCatalog } from '../features/profile/useCourseCatalog'
import { PlannerPage } from '../features/planner/PlannerPage'
import { canonicalCourseCode } from '../features/planner/model'
import type { Handover } from '../features/planner/planSync'
import { useGuestPlan } from '../features/planner/useGuestPlan'
import { GuestPlanControls } from '../features/planner/GuestPlanControls'
import { COURSE_BY_ID } from '../features/planner/courseMap'
import { displayPlans, ExampleWorkspace, GuestOptions } from '../features/planner/PlanWorkspace'

export function PublicPlanner() {
  const guest = useGuestPlan()
  const { t, lang } = useLanguage()
  const planName = displayPlans(guest, lang).find(plan => plan.id === guest.activeId)!.name
  const props = { state: guest.plan, onChange: guest.change, resetId: guest.resetId, planName }
  const { config } = useDataVersion()
  const [params, setParams] = useSearchParams()
  const saveControl = <GuestPlanControls guest={guest} planName={planName} />
  if (config.mode === 'demo' && params.get('example') === 'compare') return <ExampleWorkspace />
  if (config.mode !== 'demo') return <PlannerWorkspace {...props} saveControl={saveControl} />

  const code = canonicalCourseCode(params.get('course') ?? '')
  const requested = code && COURSE_BY_ID.has(code) ? code : null
  function clearRequest() {
    if (!requested) return
    const next = new URLSearchParams(params)
    next.delete('course')
    setParams(next, { replace: true })
  }
  return <>
    <Link className="planner-back" to="/courses">‹ {t('nav.courses')}</Link>
    <GuestOptions guest={guest} examples>{bar =>
      <PlannerPage {...props} optionsBar={bar} saveControl={saveControl} demoMap requestedCourse={requested} onRequestHandled={clearRequest} />
    }</GuestOptions>
  </>
}

export function PlannerWorkspace(props: ComponentProps<typeof PlannerPage>) {
  const { config } = useDataVersion()
  const { t } = useLanguage()
  if (config.mode === 'demo') return <>
    <Link className="planner-back" to="/courses">‹ {t('nav.courses')}</Link>
    <PlannerPage {...props} demoMap />
  </>
  return <BundlePlanner {...props} />
}

function BundlePlanner(props: ComponentProps<typeof PlannerPage>) {
  const { config } = useDataVersion()
  const { t } = useLanguage()
  const { phase, reload } = useCourseCatalog()
  const failed = phase.phase === 'ok' && phase.bundle.manifest.run_status === 'failed'
  const bundle = phase.phase === 'ok' && !failed ? phase.bundle : null
  return <>
    <Link className="planner-back" to="/courses">‹ {t('nav.courses')}</Link>
    <DatasetStatePanels phase={phase} onRetry={reload} />
    {failed && <p role="alert">{t('market.failedRefusal')}</p>}
    <PlannerPage {...props} courses={bundle?.courses} skills={bundle?.skills}
      catalogIsSample={!bundle || config.mode !== 'published' || config.synthetic === true} />
  </>
}

export function GuestPlanner({ onHandover }: { onHandover?: (draft: Handover) => void }) {
  const { t, lang } = useLanguage()
  const guest = useGuestPlan()
  const planName = displayPlans(guest, lang).find(plan => plan.id === guest.activeId)!.name
  const saveControl = (
    <div className="plan-save">
      <GuestPlanControls guest={guest} planName={planName} />
      {onHandover && guest.status !== 'saving' && guest.status !== 'conflict' && <Link to="/account"
        state={{ fromPlanner: true }}
        onClick={event => {
          if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) onHandover({
            set: { activeId: guest.activeId, plans: guest.plans }, revision: guest.storedRevision(),
          })
        }}>{t('plan.signIn')}</Link>}
    </div>
  )
  return <GuestOptions guest={guest}>{bar =>
    <PlannerWorkspace state={guest.plan} planName={planName} onChange={guest.change} resetId={guest.resetId} optionsBar={bar} saveControl={saveControl} />
  }</GuestOptions>
}
