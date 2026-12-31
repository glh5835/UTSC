import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import { ImportPlanOptions } from './ImportPlanOptions'
import { candidates, decodePlans, MAX_BUNDLE_SIZE, visibleGuest, type Candidate, type CloudPlan, type Handover, type ImportSource } from './planSync'
import { readGuest } from './guestPlanStorage'
import { displayPlans } from './PlanWorkspace'
import type { PlannerState } from './model'

const messages = {
  zh: { local:'导入本地方案', file:'从文件导入', loading:'正在核对方案…', changed:'本地方案有变化，请重新选择。', invalid:'无法读取方案。请选择有效的 UTSC 课表 JSON 文件。', none:'当前浏览器没有可导入的已保存方案。', cancel:'取消' },
  en: { local:'Import local plans', file:'Import from file', loading:'Checking plans…', changed:'Local plans changed. Select them again.', invalid:'Choose a valid UTSC JSON plan file.', none:'No saved local plans available in this browser.', cancel:'Cancel' },
  fr: { local:'Importer les plans locaux', file:'Importer un fichier', loading:'Vérification…', changed:'Les plans locaux ont changé. Sélectionnez-les à nouveau.', invalid:'Choisissez un fichier JSON de plans UTSC valide.', none:'Aucun plan local disponible dans ce navigateur.', cancel:'Annuler' },
}

interface Props {
  storageKey: string
  email: string
  failure?: string
  primary: PlannerState
  options: readonly CloudPlan[]
  completed: readonly string[]
  handover: Handover | null
  busy: boolean
  disabled: boolean
  onImport: (selected: Candidate[]) => Promise<boolean>
}

export function AccountImports({ storageKey, email, failure, primary, options, completed, handover, busy, disabled, onImport }: Props) {
  const { lang } = useLanguage()
  const m = messages[lang]
  const [source, setSource] = useState<ImportSource | null>(() => handover && visibleGuest(readGuest(storageKey), handover))
  const [items, setItems] = useState<Candidate[]>([])
  const [notice, setNotice] = useState<keyof typeof m | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const [generation, setGeneration] = useState(0)
  const [reading, setReading] = useState(false)
  function show(next: ImportSource | null, message: keyof typeof m | null = null) {
    setGeneration(n => n + 1)
    setSource(next)
    setItems([])
    setNotice(message)
  }

  useEffect(() => {
    if (!source) return
    let active = true
    setItems([])
    void candidates(displayPlans(source.set, lang), primary, completed, options).then(rows => {
      if (active) setItems(rows)
    }).catch(() => { if (active) show(null, 'invalid') })
    return () => { active = false }
  }, [source, lang, primary, completed, options])

  useEffect(() => {
    if (!source || source.file) return
    function changed(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) show(null, 'changed')
    }
    window.addEventListener('storage', changed)
    return () => window.removeEventListener('storage', changed)
  }, [source, storageKey])

  async function loadFile(input: File) {
    setReading(true)
    try {
      const set = input.size <= MAX_BUNDLE_SIZE && decodePlans(await input.text())
      if (set) show({ set, raw: null, file: true })
      else show(null, 'invalid')
    } catch { show(null, 'invalid') }
    finally { setReading(false) }
  }

  async function submit(ids: string[]) {
    if (!source || busy || disabled) return false
    if (!source.file && readGuest(storageKey).raw !== source.raw) {
      show(null, 'changed')
      return false
    }
    const selected = items.filter(item => !item.duplicate && ids.includes(item.id))
    if (!selected.length || selected.length !== ids.length) return false
    const done = await onImport(selected)
    if (done) show(null)
    return done
  }

  const loading = reading || (source !== null && !items.length)
  return <>
    <div className="plan-save">
      <button type="button" className="link-button" aria-haspopup="dialog" disabled={busy || disabled} aria-disabled={loading}
        onClick={() => {
          if (loading) return
          const local = visibleGuest(readGuest(storageKey))
          show(local, local ? null : 'none')
        }}>{m.local}</button>
      <input hidden ref={file} type="file" accept=".json,application/json" aria-label={m.file} onChange={e => {
        const input = e.currentTarget.files?.[0]
        e.currentTarget.value = ''
        if (input) void loadFile(input)
      }} />
      <button type="button" className="link-button" aria-haspopup="dialog" disabled={busy || disabled} aria-disabled={loading} onClick={() => { if (!loading) file.current?.click() }}>{m.file}</button>
      {loading ? <span role="status">{m.loading}</span> : notice && <span role="status">{m[notice]}</span>}
      {source && !items.length && <button type="button" onClick={() => show(null)}>{m.cancel}</button>}
    </div>
    {source && items.length > 0 && <ImportPlanOptions key={generation} items={items} count={options.length} email={email} busy={busy}
      disabled={disabled} failure={failure} onImport={submit} onDismiss={() => show(null)} />}
  </>
}
