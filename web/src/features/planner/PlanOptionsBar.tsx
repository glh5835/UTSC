import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Surface } from '../../components/Surface'
import { useLanguage } from '../../i18n/LanguageContext'
import { MAX_NAME_LENGTH, MAX_PLANS, type NamedPlan } from './planOptions'
import './planOptionsBar.css'

interface Props {
  maxPlans?: number
  protectedId?: string
  plans: readonly NamedPlan[]
  activeId: string
  busy: boolean
  onSwitch: (id: string) => void
  onCreate: (name: string, copy: boolean) => void
  onRename: (name: string) => void
  onDelete: () => void
  onCompare: () => void
}

const messages = {
  zh: {
    current: '当前方案', manage: '管理方案', copy: '复制方案', blank: '新建空白方案', compare: '对比方案',
    rename: '重命名', remove: '删除方案', cancel: '取消', save: '保存名称', create: '创建并切换',
    name: '方案名称', base: '方案', suffix: '副本', confirm: '确认删除',
    first: '复制或新建后，可并排对比 2 至 3 份课表。', full: '方案数量已达上限。删除一份后可以继续创建。',
    last: '至少保留一份方案。', duplicate: '已有同名方案，请换个名称。', empty: '请输入方案名称。', invalid: '请移除名称中的控制字符。',
    copyHint: '复制当前课表和已修课程。修改副本不会影响原方案。',
    blankHint: '新方案不安排课程，沿用已修课程、起始学年、年数和技能显示设置。',
    deleteHint: '此方案和它的历史版本将被永久删除。其他方案不受影响。',
  },
  en: {
    current: 'Current plan', manage: 'Manage plan', copy: 'Duplicate', blank: 'New blank plan', compare: 'Compare plans',
    rename: 'Rename', remove: 'Delete plan', cancel: 'Cancel', save: 'Save name', create: 'Create and switch',
    name: 'Plan name', base: 'Plan', suffix: 'copy', confirm: 'Confirm deletion',
    first: 'Duplicate or create a plan to compare two or three schedules side by side.',
    full: 'Plan limit reached. Delete a plan to create another.', last: 'Keep at least one plan.',
    duplicate: 'This name is in use. Choose another.', empty: 'Enter a plan name.', invalid: 'Remove control characters from the name.',
    copyHint: 'Copy the schedule and completed courses. Edits to the copy leave the original unchanged.',
    blankHint: 'Start with empty terms. Keep completed courses, start year, duration and skill display settings.',
    deleteHint: 'This permanently deletes the plan and its history. Other plans stay unchanged.',
  },
  fr: {
    current: 'Plan actuel', manage: 'Gérer le plan', copy: 'Dupliquer', blank: 'Nouveau plan vide', compare: 'Comparer les plans',
    rename: 'Renommer', remove: 'Supprimer le plan', cancel: 'Annuler', save: 'Enregistrer le nom', create: 'Créer et ouvrir',
    name: 'Nom du plan', base: 'Plan', suffix: 'copie', confirm: 'Confirmer la suppression',
    first: 'Dupliquez ou créez un plan pour comparer deux ou trois horaires côte à côte.',
    full: 'Limite atteinte. Supprimez un plan avant d’en créer un autre.', last: 'Conservez au moins un plan.',
    duplicate: 'Ce nom est déjà utilisé. Choisissez-en un autre.', empty: 'Saisissez un nom.', invalid: 'Retirez les caractères de contrôle du nom.',
    copyHint: 'Copiez le calendrier et les cours terminés. Les modifications de la copie ne changent pas le plan original.',
    blankHint: 'Les trimestres seront vides. Les cours terminés, l’année de début, la durée et l’affichage des compétences sont conservés.',
    deleteHint: 'Ce plan et son historique seront supprimés définitivement. Les autres plans ne seront pas modifiés.',
  },
}

type Action = 'copy' | 'blank' | 'manage' | 'rename' | 'remove'
const key = (name: string) => name.trim().normalize('NFKC').toLowerCase()

function suggestedName(names: readonly string[], base: string, suffix: string) {
  for (let i = 1; i <= names.length + 1; i++) {
    const tail = suffix ? ' ' + suffix + (i > 1 ? ' ' + i : '') : ' ' + i
    const stem = base.slice(0, MAX_NAME_LENGTH - tail.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd()
    const candidate = stem + tail
    if (!names.some(name => key(name) === key(candidate))) return candidate
  }
  return ''
}

export function PlanOptionsBar({ plans, activeId, busy, onSwitch, onCreate, onRename, onDelete, onCompare, maxPlans = MAX_PLANS, protectedId }: Props) {
  const { lang } = useLanguage()
  const m = messages[lang]
  const formId = useId()
  const hintId = useId()
  const field = useRef<HTMLInputElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const [operation, setOperation] = useState<{ action: Action; id: string } | null>(null)
  const [name, setName] = useState('')
  const current = plans.find(plan => plan.id === activeId)
  const full = plans.length >= maxPlans
  const single = plans.length < 2
  const action = operation?.id === activeId ? operation.action : null
  const creating = action === 'copy' || action === 'blank'
  const editing = creating || action === 'rename'
  const duplicate = plans.some(plan => (creating || plan.id !== activeId) && key(plan.name) === key(name))
  const error = !name.trim() ? m.empty : /[\u0000-\u001f\u007f]/.test(name.trim()) ? m.invalid : duplicate ? m.duplicate : ''
  const invalid = !!error || (action === 'rename' && current?.name === name.trim()) || (creating && full)

  useLayoutEffect(() => {
    if (editing) {
      field.current?.focus()
      field.current?.select()
    } else if (action === 'remove') cancel.current?.focus()
  }, [action, editing])

  if (!current) return null

  function begin(next: Action) {
    if (!current || busy) return
    if (next === 'copy' || next === 'blank') {
      const copy = next === 'copy'
      setName(suggestedName(plans.map(p => p.name), copy ? current.name : m.base, copy ? m.suffix : ''))
    } else setName(current.name)
    setOperation({ action: next, id: activeId })
  }

  function close() {
    setOperation(null)
    setName('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !editing || invalid) return
    close()
    if (action === 'rename') onRename(name.trim())
    else onCreate(name.trim(), action === 'copy')
  }

  return <>
    <div className="po-bar planner-no-print" role="group" aria-label={m.manage}>
      <div className="po-row">
        <div className="po-picker">
          <label>
            <span>{m.current} <small>{plans.length} / {maxPlans}</small></span>
            <select aria-label={m.current} title={current.name} value={activeId} disabled={busy}
              onChange={event => onSwitch(event.currentTarget.value)}>
              {plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
            </select>
          </label>
          <button type="button" className="planner-button po-manage" aria-label={m.manage} title={m.manage} hidden={current.id === protectedId}
            aria-haspopup="dialog" disabled={busy || current.id === protectedId} onClick={() => begin('manage')}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <circle cx="4" cy="10" r="1.6" /><circle cx="10" cy="10" r="1.6" /><circle cx="16" cy="10" r="1.6" />
            </svg>
          </button>
        </div>
        <div className="po-actions">
          <button type="button" className="planner-button" aria-haspopup="dialog" disabled={busy || full} onClick={() => begin('copy')}>
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="7" y="7" width="11" height="11" rx="2" /><path d="M13 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1" />
            </svg>
            {m.copy}
          </button>
          <button type="button" className="planner-button" aria-haspopup="dialog" disabled={busy || full} onClick={() => begin('blank')}>
            <span aria-hidden="true">+</span>{m.blank}
          </button>
          <button type="button" className="planner-button po-primary" disabled={busy || single} onClick={onCompare}>
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="2" y="3" width="6" height="14" rx="1.5" /><rect x="12" y="3" width="6" height="14" rx="1.5" />
            </svg>
            {m.compare}
          </button>
        </div>
      </div>
      {(single || full) && <p className="po-hint">{single ? m.first : m.full}</p>}
      {action && <Surface kind="confirm" className="po-dialog" title={m[action]}
        subtitle={current.name} onDismiss={close}
        onBack={action === 'remove' || action === 'rename' ? () => begin('manage') : undefined}
        footer={action === 'manage' ? undefined : <div className="po-buttons" data-delete={action === 'remove'}>
          <button type="button" className="planner-button" ref={cancel} onClick={close}>{m.cancel}</button>
          {action === 'remove'
            ? <button type="button" className="planner-button po-danger" disabled={busy || single} onClick={() => {
                if (single || busy) return
                close()
                onDelete()
              }}>{m.confirm}</button>
            : <button type="submit" form={formId} className="planner-button po-primary" disabled={busy || invalid}>
                {creating ? m.create : m.save}
              </button>}
        </div>}>
        {action === 'manage' ? <>
          {single && <p>{m.last}</p>}
          <div className="po-buttons">
            <button type="button" className="planner-button" disabled={busy} onClick={() => begin('rename')}>{m.rename}</button>
            <button type="button" className="planner-button po-danger" disabled={busy || single} onClick={() => begin('remove')}>{m.remove}</button>
          </div>
        </> : action === 'remove'
          ? <p>{m.deleteHint}</p>
          : <form id={formId} onSubmit={submit}>
            <label>{m.name}
              <input type="text" ref={field} autoComplete="off" maxLength={MAX_NAME_LENGTH} value={name}
                aria-invalid={!!error} aria-describedby={hintId} onChange={event => setName(event.target.value)} />
            </label>
            <p id={hintId} aria-live="polite">{error ? <span className="po-error">{error}</span> :
              action === 'copy' ? m.copyHint : action === 'blank' ? m.blankHint : null}</p>
          </form>}
      </Surface>}
    </div>
    <p className="planner-print-only">{current.name}</p>
  </>
}
