import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import { Surface } from '../../components/Surface'
import { PlanChanges } from './PlanChanges'
import { downloadPlans } from './downloadPlans'
import { displayPlans } from './PlanWorkspace'
import { PlanHistory } from './PlanHistory'
import { encodePlans } from './planSync'
import { decodeBackup, encodeBackup, MAX_BACKUP_BYTES } from './guestPlanStorage'
import type { GuestPlan } from './useGuestPlan'
import type { PlannerState } from './model'
import messages from './guestPlanMessages'
import en from './en'
import fr from './fr'
import zh from './zh'
import './guestPlanControls.css'

type Step = 'manage' | 'disable' | 'enable' | 'restore' | 'latest' | 'overwrite' | 'clear' | 'preview'

function Summary({ plan }: { plan: PlannerState }) {
  const { lang } = useLanguage()
  const m = messages[lang]
  return <div className="gp-summary">
    <strong>{{ en, zh, fr }[lang][plan.program]}</strong>
    <span>{plan.startYear}–{plan.startYear + plan.years}</span>
    <span>{m.planned} <b>{Object.values(plan.terms).flat().length}</b></span>
    <span>{m.completed} <b>{plan.completed.length}</b></span>
  </div>
}

export function GuestPlanControls({ guest, planName }: { guest: GuestPlan; planName: string }) {
  const { lang } = useLanguage()
  const m = messages[lang]
  const { status, savedAt, autoSave, hasStored } = guest
  const pending = status === 'saving'
  const blocked = status === 'invalid' || status === 'conflict'
  const unavailable = status === 'unavailable'
  const attention = blocked || unavailable
  const [visible, setVisible] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const seq = useRef(0)
  const [step, setStep] = useState<Step>('manage')
  const [backup, setBackup] = useState<PlannerState | null>(null)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [imported, setImported] = useState(false)
  const time = savedAt && new Date(savedAt)
  const short = time && time.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })
  const full = time && time.toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })
  const restored = guest.restored && status === 'saved'
  const statusLabel = restored ? m.restored : m[status]
  const errorText = status === 'invalid' ? m.invalidHint : status === 'conflict' ? m.conflictHint
    : autoSave ? m.failure : m.failedOff

  // Cancel a file read or confirmation if a newer draft arrives in another tab.
  useEffect(() => {
    if (blocked) reset()
  }, [blocked, savedAt])

  function reset() {
    seq.current++
    setStep('manage')
    setBackup(null)
    setReading(false)
    setError('')
    setImported(false)
  }

  function open(next: Step) {
    reset()
    setStep(next)
    setVisible(true)
  }

  function apply(action: () => void) {
    reset()
    action()
  }

  function download(all = false) {
    setError('')
    try {
      downloadPlans(all ? encodePlans(guest) : encodeBackup(guest.plan), all)
    } catch { setError(m.exportError) }
  }

  async function preview(file: File) {
    reset()
    if (file.size > MAX_BACKUP_BYTES) {
      setError(m.large + ' ' + Math.ceil(MAX_BACKUP_BYTES / 1024) + ' KB')
      return
    }
    const id = seq.current
    setReading(true)
    try {
      const plan = decodeBackup(await file.text())
      if (seq.current !== id) return
      if (plan) {
        setBackup(plan)
        setStep('preview')
      } else setError(m.badFile)
    } catch {
      if (seq.current === id) setError(m.badFile)
    } finally {
      if (seq.current === id) setReading(false)
    }
  }

  const confirm = {
    disable: [m.disableHint, m.remove, () => guest.disable(true)],
    enable: [m.enableHint, m.enable, guest.enable],
    restore: [m.restoreHint, m.confirmReload, guest.reload],
    latest: [m.latestHint, m.confirmReload, guest.reload],
    overwrite: [m.overwriteHint, m.confirmOverwrite, guest.overwrite],
    clear: [m.clearHint, m.confirmDelete, guest.clear],
    preview: [autoSave && !unavailable ? m.importHint : m.importMemory, m.replace, () => {
      if (backup) { guest.importBackup(backup); setImported(true) }
    }],
  } as const

  return <>
    <div className="gp-toolbar" data-attention={attention}>
      <span className="gp-status" role={attention ? 'alert' : 'status'} data-status={status}>
        {statusLabel}
        {time && status === 'saved' && <time dateTime={time.toISOString()} title={full || undefined}>{restored ? full : short}</time>}
      </span>
      <button type="button" className="planner-button" aria-haspopup="dialog" onClick={() => open('manage')}>
        {attention ? m.resolve : m.manage}
      </button>
    </div>
    <PlanHistory key={guest.activeId} planName={planName} mode="guest" current={guest.plan} revision={guest.revision}
      versions={guest.history} onRestore={guest.restoreVersion}
      blocked={pending ? 'busy' : status === 'conflict' ? 'conflict' : unavailable || !autoSave || status === 'invalid' ? 'disabled' : undefined} />
    {guest.firstSave && status === 'saved' && <div className="gp-tip">
      <span>{m.first}</span>
      <button type="button" onClick={() => open('disable')}>{m.privateMode}</button>
      <button type="button" aria-label={m.dismiss} onClick={guest.dismiss}>×</button>
    </div>}
    {unavailable && <div className="gp-tip" role="note">{errorText}</div>}
    {visible && <Surface className="gp-dialog" kind="task"
      title={step === 'manage' ? m.title : m[step]} onDismiss={() => { reset(); setVisible(false) }}
      onBack={step === 'manage' ? undefined : reset} dismissible={!pending}
      subtitle={<><strong>{planName}</strong> · {statusLabel}</>}
      footer={step === 'manage' ? <div className="gp-foot">
          <button type="button" className="gp-danger" disabled={pending || unavailable || reading || status === 'conflict'}
            onClick={() => setStep('clear')}>{m.clear}</button>
          <button type="button" disabled={pending} onClick={() => { reset(); setVisible(false) }}>{m.finish}</button>
        </div> : <div className="gp-foot">
          <button type="button" onClick={reset}>{m.cancel}</button>
          {step === 'disable' && <button type="button" onClick={() => apply(() => guest.disable(false))}>{m.keep}</button>}
          {step === 'enable' && <button type="button" onClick={() => setStep('restore')}>{m.restore}</button>}
          <button type="button" className={step === 'clear' || step === 'disable' || step === 'overwrite' ? 'gp-danger' : 'gp-primary'}
            disabled={pending} onClick={() => apply(confirm[step][2])}>{confirm[step][1]}</button>
        </div>}>
      <div className="gp-body">
        {step === 'manage' ? <>
          <Summary plan={guest.plan} />
          {time && <p className="gp-stamp">{m.last} <time dateTime={time.toISOString()}>{full}</time></p>}
          {attention && <div className="gp-warning">
            <p role="alert">{errorText}</p>
            <div className="gp-buttons">
              {unavailable && <button type="button" onClick={guest.retry}>{m.retry}</button>}
              {status === 'conflict' && <button type="button" onClick={() => setStep('latest')}>{m.latest}</button>}
              {blocked && <button type="button" onClick={() => setStep('overwrite')}>{m.overwrite}</button>}
            </div>
          </div>}
          {!attention && <section>
            <label className="gp-toggle">{m.auto}
              <input type="checkbox" role="switch" checked={autoSave} disabled={pending || reading}
                onChange={() => {
                  if (hasStored) setStep(autoSave ? 'disable' : 'enable')
                  else if (autoSave) guest.disable(false)
                  else guest.enable()
                }} />
            </label>
            <p>{autoSave ? m.privacy : m.memory}</p>
            {!autoSave && hasStored && <>
              <p>{m.retained}</p>
              <button type="button" disabled={pending || reading} onClick={() => setStep('restore')}>{m.restore}</button>
            </>}
          </section>}
          <section>
            <h3>{m.backup}</h3>
            <p>{m.backupHint}</p>
            <div className="gp-buttons">
              <button type="button" onClick={() => download()}>{m.download}</button>
              <input ref={input} type="file" hidden accept=".json,application/json" aria-label={m.upload}
                onChange={event => {
                  const file = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (file) void preview(file)
                }} />
              <button type="button" disabled={pending || blocked || reading} onClick={() => input.current?.click()}>
                {reading ? m.reading : m.upload}
              </button>
            </div>
            <div className="gp-buttons">
              <button type="button" onClick={() => download(true)}>{{zh:'导出全部方案供账号导入',en:'Export all plans for account import',fr:'Exporter tous les plans pour le compte'}[lang]}</button>
            </div>
            {error && <p role="alert">{error}</p>}
            {imported && <p role="status">{m.done}</p>}
          </section>
        </> : <>
          <p>{confirm[step][0]}</p>
          {step === 'preview' && backup && <>
            <Summary plan={backup} />
            <PlanChanges current={guest.plan} target={backup} />
          </>}
          {(step === 'overwrite' || step === 'enable' || (autoSave && !attention && (step === 'clear' || step === 'disable'))) && <ul className="gp-scope">
            {displayPlans(guest, lang).map(plan => <li key={plan.id}>{plan.name}</li>)}
          </ul>}
        </>}
      </div>
    </Surface>}
  </>
}
