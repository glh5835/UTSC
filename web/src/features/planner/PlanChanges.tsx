import { useLanguage } from '../../i18n/LanguageContext'
import { planTerms, type PlannerState } from './model'
import { comparePlans } from './planHistoryModel'
import copy from './planHistoryMessages'
import en from './en'
import fr from './fr'
import zh from './zh'
import './planHistory.css'

export function samePlan(diff: ReturnType<typeof comparePlans>) {
  return !diff.settingsChanged && !diff.added.length && !diff.removed.length && !diff.moved.length &&
    !diff.completedAdded.length && !diff.completedRemoved.length
}

export function PlanChanges({ current, target }: { current: PlannerState; target: PlannerState }) {
  const { lang } = useLanguage()
  const m = copy[lang]
  const p = { en, fr, zh }[lang]
  const changes = comparePlans(current, target)
  if (samePlan(changes)) return <p className="ph-note">{m.same}</p>

  const labels = (plan: PlannerState) => new Map(planTerms(plan).map(term => [term.id, lang === 'zh'
    ? `${term.calendarYear} 年${p[term.season]}` : `${p[term.season]} ${term.calendarYear}`]))
  const before = labels(current)
  const after = labels(target)
  const list = (label: string, codes: readonly string[], kind: 'add'|'remove') => codes.length > 0 &&
    <div data-kind={kind}><dt>{label} ({codes.length})</dt><dd>{codes.join(', ')}</dd></div>

  return <div className="ph-changes" aria-live="polite">
    <h3>{m.changes}</h3>
    {changes.settingsChanged && <p className="ph-note">{m.settings}</p>}
    <dl className="ph-list">
      {list(m.removed, changes.removed, 'remove')}
      {list(m.added, changes.added, 'add')}
      {!!changes.moved.length && <div><dt>{m.moved} ({changes.moved.length})</dt><dd>
        {changes.moved.map(({ code, from, to }) => <div key={code}>
          <b>{code}</b> {before.get(from)} → {after.get(to)}
        </div>)}
      </dd></div>}
      {list(m.completedRemoved, changes.completedRemoved, 'remove')}
      {list(m.completedAdded, changes.completedAdded, 'add')}
    </dl>
  </div>
}
