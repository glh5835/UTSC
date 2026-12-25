import { useLayoutEffect, useRef, useState } from 'react'
import { Surface } from '../../components/Surface'
import { useLanguage } from '../../i18n/LanguageContext'
import { planTerms, type PlannerState } from './model'
import en from './en'
import fr from './fr'
import zh from './zh'
import './importPlanOptions.css'
import planMessages from './accountPlanMessages'
import { ACCOUNT_OPTION_LIMIT as limit } from './planSync'

export interface ImportPlanItem {
  id: string
  name: string
  plan: PlannerState
  duplicate: boolean
  excluded: number
}

interface Props {
  items: readonly ImportPlanItem[]
  email: string
  failure?: string
  count: number
  busy: boolean
  disabled: boolean
  onImport: (ids: string[]) => Promise<boolean>
  onDismiss: () => void
}

const labels = {
  zh: {
    title: '导入本地方案', check: '核对导入内容', account: '目标账号', all: '全选', none: '取消全选',
    note: '只会新增方案，主课表和已有方案都不会被覆盖。重名方案会自动编号。',
    detail: '本地副本和个人资料保持不变。每份方案只导入当前版本，不导入历史记录。',
    privacy: '使用共用电脑时，请先确认这些方案属于你。',
    duplicate: '已导入', preview: '按学期预览', empty: '未安排课程', existing: '没有需要导入的新方案。',
    cancel: '取消', next: '下一步', back: '返回选择', confirm: '确认导入', working: '正在导入…',
    blocked: '暂时无法导入，请先处理当前课表的修改或冲突。',
    summary: (n: number, completed: number) => `已排 ${n} 门，已修 ${completed} 门`,
    excluded: (n: number) => `已从排课中排除 ${n} 门账号已修课程`,
    capacity: (n: number, left: number) => `已选 ${n} 份，账号可再添加 ${left} 份方案（上限 ${limit} 份，主课表另计）`,
    excess: (n: number) => `超出容量，请减少 ${n} 份后再导入。`,
  },
  en: {
    title: 'Import local plans', check: 'Review import', account: 'Destination account', all: 'Select all', none: 'Deselect all',
    note: 'Import adds new plans only. Your main schedule and existing plans stay intact. Matching names get a number.',
    detail: 'Local copies and your profile stay unchanged. Only the current version of each plan is imported, without its history.',
    privacy: 'On a shared computer, check that these plans belong to you.',
    duplicate: 'Already imported', preview: 'Preview by term', empty: 'No courses scheduled', existing: 'No new plans to import.',
    cancel: 'Cancel', next: 'Next', back: 'Back to selection', confirm: 'Confirm import', working: 'Importing…',
    blocked: 'Resolve pending changes or conflicts in the current plan before importing.',
    summary: (n: number, completed: number) => `${n} planned, ${completed} completed`,
    excluded: (n: number) => `Skipped ${n} completed ${n === 1 ? 'course' : 'courses'} from your account`,
    capacity: (n: number, left: number) => `${n} selected, ${left} of ${limit} extra plan slots available. Your main schedule is separate.`,
    excess: (n: number) => `Deselect ${n} ${n === 1 ? 'plan' : 'plans'} to fit the available space.`,
  },
  fr: {
    title: 'Importer les plans locaux', check: 'Vérifier l’importation', account: 'Compte destinataire', all: 'Tout sélectionner', none: 'Tout désélectionner',
    note: 'Seuls de nouveaux plans seront ajoutés. Le plan principal et les autres plans resteront intacts. Les noms identiques seront numérotés.',
    detail: 'Les copies locales et le profil resteront inchangés. Seule la version actuelle de chaque plan sera importée, sans historique.',
    privacy: 'Sur un ordinateur partagé, vérifiez que ces plans vous appartiennent.',
    duplicate: 'Déjà importé', preview: 'Aperçu par trimestre', empty: 'Aucun cours prévu', existing: 'Aucun nouveau plan à importer.',
    cancel: 'Annuler', next: 'Suivant', back: 'Revoir la sélection', confirm: 'Confirmer l’importation', working: 'Importation…',
    blocked: 'Avant d’importer, réglez les modifications ou conflits en cours dans votre plan.',
    summary: (n: number, completed: number) => `${n} cours ${n === 1 ? 'prévu' : 'prévus'}, ${completed} ${completed === 1 ? 'terminé' : 'terminés'}`,
    excluded: (n: number) => `${n} cours déjà ${n === 1 ? 'terminé exclu' : 'terminés exclus'} du plan`,
    capacity: (n: number, left: number) => `Sélection de ${n} sur ${left} places disponibles. Maximum de ${limit} plans en plus du plan principal.`,
    excess: (n: number) => `Désélectionnez ${n} ${n === 1 ? 'plan' : 'plans'} pour pouvoir continuer.`,
  },
}

export function ImportPlanOptions({ items, email, count, busy, disabled, failure, onImport, onDismiss }: Props) {
  const { lang } = useLanguage()
  const m = labels[lang]
  const p = { en, fr, zh }[lang]
  const [failed, setFailed] = useState(false)
  const nextButton = useRef<HTMLButtonElement>(null)
  const inFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [unchecked, setUnchecked] = useState<string[]>([])
  const [review, setReview] = useState<string | null>(null)
  const available = items.filter(item => !item.duplicate)
  const selected = available.filter(item => !unchecked.includes(item.id))
  const allChecked = selected.length === available.length
  const remaining = Math.max(0, limit - count)
  const excess = selected.length - remaining
  const waiting = busy || submitting
  const locked = waiting || disabled || !selected.length || excess > 0
  // Never allow another tab's draft or a new account to silently change a confirmation.
  const signature = JSON.stringify([email, count, selected.map(({ id, name, plan, excluded }) => [id, name, plan, excluded])])
  const confirming = review !== null && review === signature

  useLayoutEffect(() => {
    if (!review) return
    if (!confirming || disabled) {
      setReview(null)
      return
    }
  }, [review, confirming, disabled])

  function back() {
    setReview(null)
    requestAnimationFrame(() => nextButton.current?.focus())
  }

  async function submit() {
    if (locked || !confirming || inFlight.current) return
    inFlight.current = true
    setSubmitting(true)
    setFailed(false)
    try {
      if (!await onImport(selected.map(item => item.id))) setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      inFlight.current = false
      setSubmitting(false)
      setReview(null)
    }
  }

  return <Surface kind="task" title={confirming ? m.check : m.title} onDismiss={onDismiss}
    subtitle={<>{m.account} · <strong>{email}</strong></>}
    dismissible={!waiting} onBack={confirming ? back : undefined}
    footer={<div className="ip-options ip-footer">
      <p role="status">{available.length ? m.capacity(selected.length, remaining) : m.existing}</p>
      {excess > 0 && <p role="alert">{m.excess(excess)}</p>}
      {disabled && !waiting && <p role="alert">{m.blocked}</p>}
      {failed && !waiting && !disabled && <p role="alert">{failure || planMessages[lang].fail}</p>}
      <div className="ip-actions" data-review={confirming}>
        {confirming
          ? <button type="button" disabled={waiting} onClick={back}>{m.back}</button>
          : <button type="button" disabled={waiting} onClick={onDismiss}>{m.cancel}</button>}
        {confirming
          ? <button type="button" className="ip-primary" onClick={submit} disabled={locked}>{waiting ? m.working : m.confirm}</button>
          : <button type="button" disabled={locked} className="ip-primary" ref={nextButton}
              onClick={() => setReview(signature)}>{m.next}</button>}
      </div>
    </div>}>
    <div className="ip-options" aria-busy={waiting}>
      <p>{m.note}</p>
      <p>{confirming ? m.detail : m.privacy}</p>

      {!confirming && available.length > 0 && <button type="button" className="ip-all" disabled={waiting}
        onClick={() => setUnchecked(allChecked ? available.map(item => item.id) : [])}>{allChecked ? m.none : m.all}</button>}
      <ul>
        {(confirming ? selected : items).map(({ id, name, plan, duplicate, excluded }) => {
          const checked = !duplicate && !unchecked.includes(id)
          const terms = planTerms(plan).filter(t => plan.terms[t.id]?.length)
          return <li key={id} data-checked={checked}>
            <div className="ip-row">
              <label>
                {!confirming && <input type="checkbox" aria-label={name} checked={checked} disabled={waiting || duplicate}
                  onChange={() => setUnchecked(prev => checked ? [...prev, id] : prev.filter(value => value !== id))} />}
                <span>
                  <strong>{name}</strong>
                  <small>{plan.startYear}–{plan.startYear + plan.years} / {m.summary(Object.values(plan.terms).flat().length, plan.completed.length)}</small>
                  {!!excluded && <small>{m.excluded(excluded)}</small>}
                </span>
              </label>
              {duplicate && <span className="ip-duplicate">{m.duplicate}</span>}
            </div>
            {!confirming && !duplicate && <details>
              <summary>{m.preview}</summary>
              <dl>
                {terms.length ? terms.map(t => <div key={t.id}>
                  <dt>{lang === 'zh' ? `${t.calendarYear} 年${p[t.season]}` : `${p[t.season]} ${t.calendarYear}`}</dt>
                  <dd>{plan.terms[t.id]?.join(', ')}</dd>
                </div>) : <div><dt>{m.empty}</dt><dd>—</dd></div>}
                {plan.completed.length > 0 && <div><dt>{p.completed}</dt><dd>{plan.completed.join(', ')}</dd></div>}
              </dl>
            </details>}
          </li>
        })}
      </ul>
    </div>
  </Surface>
}
