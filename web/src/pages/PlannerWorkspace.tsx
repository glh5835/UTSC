import { useState, type ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { useDataVersion } from '../data/DataVersionContext'
import { useLanguage } from '../i18n/LanguageContext'
import { DatasetStatePanels } from '../features/market/useMarketBundle'
import { useCourseCatalog } from '../features/profile/useCourseCatalog'
import { PlannerPage } from '../features/planner/PlannerPage'
import { createPlannerState, type PlannerState } from '../features/planner/model'
import { readGuestDraft, storeGuestDraft } from '../features/planner/draft'

export function PlannerWorkspace(props: ComponentProps<typeof PlannerPage>) {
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

export function GuestPlanner({ onHandover }: { onHandover?: (draft: PlannerState) => void }) {
  const { t } = useLanguage()
  const [state, setState] = useState(() => readGuestDraft() ?? createPlannerState())
  return <PlannerWorkspace state={state} onChange={next => { setState(next); storeGuestDraft(next) }} saveControl={
    <div className="plan-save">
      <span>{t('plan.guest')}</span>
      {onHandover && <Link to="/account" state={{ fromPlanner: true }}
        onClick={event => {
          if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) onHandover(state)
        }}>{t('plan.signIn')}</Link>}
    </div>
  } />
}
