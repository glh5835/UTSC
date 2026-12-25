import { useEffect, useState } from 'react'
import { Surface } from '../../components/Surface'
import { useLanguage } from '../../i18n/LanguageContext'
import { planTerms, type PlannerState, type PlannerTerm } from './model'
import { comparePlans, HISTORY_LIMIT, type PlanVersion } from './planHistoryModel'
import copy from './planHistoryMessages'
import { PlanChanges, samePlan } from './PlanChanges'
import en from './en'
import fr from './fr'
import zh from './zh'
import './planHistory.css'

interface Props {
  planName: string
  account?: string
  current: PlannerState
  revision: number
  versions: readonly PlanVersion[]
  mode: 'guest' | 'account'
  blocked?: 'unsaved' | 'conflict' | 'busy' | 'disabled'
  onRestore: (version: PlanVersion) => Promise<boolean>
  onOpen?: () => void
  loading?: boolean
  error?: string
}

export function PlanHistory({ planName, account, current, revision, versions, mode, blocked, onRestore, onOpen, loading, error }: Props) {
  const { lang } = useLanguage()
  const m = copy[lang]
  const p = { en, fr, zh }[lang]
  const [openedAt, setOpenedAt] = useState<number | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [success, setSuccess] = useState(false)
  const active = openedAt !== null

  useEffect(() => {
    if (!success) return
    const timer = window.setTimeout(() => setSuccess(false), 5000)
    return () => window.clearTimeout(timer)
  }, [success])

  function open() {
    setSuccess(false)
    setFailed(false)
    setConfirming(false)
    setSelected(null)
    setOpenedAt(revision)
    if (blocked !== 'disabled') onOpen?.()
  }

  const history = active && blocked !== 'disabled' ? versions.slice(0, HISTORY_LIMIT) : []
  const target = selected === null ? history[0] : history.find(v => v.revision === selected)
  const stale = blocked !== 'disabled' && (openedAt !== revision || (selected !== null && !target))
  const identical = target && samePlan(comparePlans(current, target.plan))
  const locked = Boolean(stale || blocked || pending || loading || error || !target || identical)

  async function restore() {
    if (locked || !confirming || !target) return
    setPending(true)
    setFailed(false)
    try {
      if (await onRestore(target)) {
        setOpenedAt(null)
        setSuccess(true)
      } else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
      setConfirming(false)
    }
  }

  const termText = (term: PlannerTerm) => lang === 'zh'
    ? `${term.calendarYear} 年${p[term.season]}` : `${p[term.season]} ${term.calendarYear}`
  const summary = (plan: PlannerState, title: string, number: number) => <section>
    <h3>{title} {number > 0 && <small>v{number}</small>}</h3>
    <strong>{p[plan.program]}</strong>
    <span>{plan.startYear}–{plan.startYear + plan.years} / {plan.showSkills ? m.skillsOn : m.skillsOff}</span>
    <span>{m.planned} <b>{Object.values(plan.terms).flat().length}</b>　{m.completed} <b>{plan.completed.length}</b></span>
  </section>
  const list = (label: string, codes: readonly string[], kind = '') => codes.length > 0 &&
    <div data-kind={kind}><dt>{label} ({codes.length})</dt><dd>{codes.join(', ')}</dd></div>

  return <>
    <button type="button" className="planner-button ph-trigger" aria-haspopup="dialog" onClick={open}>{m.title}</button>
    {success && <span role="status" className="ph-success">{m.success}</span>}
    {active && <Surface kind="task" className="ph-modal" title={confirming ? m.confirm : m.title}
      subtitle={<><strong>{planName}</strong>{account && <> · {account}</>}</>}
      onDismiss={() => setOpenedAt(null)} dismissible={!pending}
      onBack={confirming ? () => setConfirming(false) : undefined}
      footer={<div className="ph-actions" data-confirm={confirming}>
        <button type="button" className="planner-button" disabled={pending}
          onClick={() => confirming ? setConfirming(false) : setOpenedAt(null)}>{confirming ? m.back : m.cancel}</button>
        {target && <button type="button" className="planner-button ph-action" disabled={locked} onClick={() => {
          if (confirming) void restore()
          else {
            setSelected(target.revision)
            setConfirming(true)
          }
        }}>{pending ? m.pending : confirming ? m.confirm : m.restore}</button>}
      </div>}>
      <div className="ph-body" key={confirming ? 'confirm' : 'preview'}>
        <p className="ph-note">{confirming ? mode === 'guest' ? m.confirmGuest : m.confirmAccount : m[mode]}</p>
        {pending ? <p role="status">{m.pending}</p> : <>
          {blocked && <p role="status" className="ph-notice">{m[blocked]}</p>}
          {loading ? <p role="status">{m.loading}</p> : error ? <div className="ph-notice" role="alert">
            <p>{error}</p>
            {onOpen && <button type="button" className="planner-button" onClick={open}>{m.retry}</button>}
          </div> : stale ? <p role="alert" className="ph-notice">{m.stale}</p> : <>
            {failed && !blocked && <p className="ph-notice" role="alert">{m.failed}</p>}
            {target && !confirming && <label>{m.select}
              <select value={target.revision} onChange={e => { setSelected(Number(e.target.value)); setFailed(false) }}>
                {history.map(v => <option key={v.revision} value={v.revision}>
                  {m.version} {v.revision} — {v.savedAt ? new Date(v.savedAt).toLocaleString(lang, {
                    dateStyle: 'medium', timeStyle: 'medium',
                  }) : m.unknown}
                </option>)}
              </select>
            </label>}
            {blocked !== 'disabled' && <div className="ph-comparison">
              {summary(current, m.current, blocked === 'unsaved' ? 0 : revision)}
              {target && summary(target.plan, m.target, target.revision)}
            </div>}
            {!target && !blocked && <p className="ph-note">{m.empty}</p>}
            {target && <PlanChanges current={current} target={target.plan} />}
            {target && <details key={target.revision} className="ph-preview">
              <summary>{m.preview}</summary>
              <dl className="ph-list">
                {planTerms(target.plan).map(term =>
                  <div key={term.id}><dt>{termText(term)}</dt><dd>{target.plan.terms[term.id]?.join(', ') || '—'}</dd></div>)}
                {list(p.completed, target.plan.completed)}
              </dl>
            </details>}
          </>}
        </>}
      </div>
    </Surface>}
  </>
}
