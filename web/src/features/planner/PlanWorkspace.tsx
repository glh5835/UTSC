import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { PlanComparison, type ComparePreferences } from './PlanComparison'
import { PlanOptionsBar } from './PlanOptionsBar'
import { PlannerPage } from './PlannerPage'
import { createPlannerState, type PlannerState } from './model'
import { activePlan, createOption, deleteOption, renameOption, switchOption, updateActive, type PlanSet } from './planOptions'
import type { GuestPlan } from './useGuestPlan'

const copy = {
  zh: { original: '原始方案', example: '查看对比示例', back: '返回我的课表', info: '示例可自由修改，刷新后重置。不会更改你的课表。', names: ['软件开发', '数据科学', '暑期分流'] },
  en: { original: 'Original plan', example: 'See a comparison example', back: 'My plans', info: 'Edit these examples freely. Refresh to reset. Your plans stay separate.', names: ['Software development', 'Data science', 'Summer courses'] },
  fr: { original: 'Plan initial', example: 'Voir un exemple', back: 'Mes plans', info: 'Exemples modifiables et réinitialisés à chaque actualisation. Vos plans restent intacts.', names: ['Développement logiciel', 'Science des données', 'Cours d’été'] },
}

export function displayPlans(set: PlanSet, lang: keyof typeof copy) {
  const taken = new Set(set.plans.map(p => p.name.normalize('NFKC').toLowerCase()))
  const original = copy[lang].original
  let label = original
  for (let suffix = 2; taken.has(label.toLowerCase()); suffix++) label = original + ' ' + suffix
  return set.plans.map(p => p.name ? p : { ...p, name: label })
}

export function GuestOptions({ guest, children, examples = false }: {
  guest: GuestPlan; children: (bar: ReactNode) => ReactNode; examples?: boolean
}) {
  const { lang } = useLanguage()
  const [params, setParams] = useSearchParams()
  const [prefs, remember] = useState<ComparePreferences>()
  const plans = displayPlans(guest, lang)
  const busy = ['saving', 'conflict', 'invalid'].includes(guest.status)
  function compare(show: boolean) {
    const next = new URLSearchParams(params)
    if (show) next.set('compare', '1')
    else next.delete('compare')
    setParams(next, { replace: !show })
    window.scrollTo(0, 0)
  }
  if (params.get('compare') === '1' && !params.has('course') && plans.length > 1 && !['conflict','invalid'].includes(guest.status)) {
    return <PlanComparison plans={plans} activeId={guest.activeId} preferences={prefs} remember={remember} onEdit={id => {
      if (id !== guest.activeId) guest.switchPlan(id)
      compare(false)
    }} />
  }

  return children(<>
    <PlanOptionsBar plans={plans} activeId={guest.activeId} busy={busy} onSwitch={guest.switchPlan}
      onCreate={guest.createPlan} onRename={guest.renamePlan} onDelete={guest.deletePlan}
      onCompare={() => compare(true)} />
    {examples && plans.length === 1 && <Link className="po-example planner-no-print" to="/planner?example=compare">{copy[lang].example}</Link>}
  </>)
}

// Isolated example for trying the comparison without inserting sample courses into a student's plans.
export function examplePlans(lang: keyof typeof copy): PlanSet {
  const base: PlannerState = { ...createPlannerState(), startYear: 2026, showSkills: true,
    completed: ['CSCA08H3', 'MATA31H3'] }
  const terms: PlannerState['terms'][] = [
    { '1-winter': ['CSCA48H3','MATA22H3','MATA37H3'], '2-fall': ['CSCB07H3','CSCB09H3','CSCB36H3'],
      '2-winter': ['CSCB63H3','CSCC01H3','MATB24H3'], '3-fall': ['CSCC43H3','CSCC09H3'] },
    { '1-winter': ['CSCA48H3','MATA22H3','MATA37H3'], '2-fall': ['STAB52H3','MATB24H3','MATB41H3'],
      '2-winter': ['STAB57H3','STAC62H3'], '3-fall': ['STAC67H3','CSCC11H3','STAD78H3'], '3-winter': ['STAD29H3'] },
    { '1-winter': ['CSCA48H3','MATA22H3'], '1-summer': ['MATA37H3'], '2-fall': ['CSCB07H3','CSCB36H3'],
      '2-winter': ['CSCB63H3','MATB24H3'], '2-summer': ['CSCB09H3','STAB52H3'], '3-fall': ['CSCC43H3','STAB57H3'] },
  ]
  return { activeId: 'sample0', plans: terms.map((arrangement, index) => ({
    id: 'sample' + index, name: copy[lang].names[index], plan: { ...base, terms: arrangement },
  })) }
}

export function ExampleWorkspace() {
  const { lang } = useLanguage()
  const [set, setPlans] = useState(() => examplePlans(lang))
  const [comparing, setComparing] = useState(true)
  const [prefs, remember] = useState<ComparePreferences>()
  function edit(next: PlanSet | null) {
    if (next) setPlans(next)
    setComparing(false)
    window.scrollTo(0, 0)
  }
  return <>
    <div className="po-demo-note"><span>{copy[lang].info}</span><Link to="/planner">{copy[lang].back}</Link></div>
    {comparing
      ? <PlanComparison plans={set.plans} activeId={set.activeId} preferences={prefs} remember={remember} onEdit={id => edit(switchOption(set, id))} />
      : <PlannerPage key={set.activeId} state={activePlan(set).plan} planName={activePlan(set).name} demoMap
          onChange={plan => setPlans(updateActive(set, plan))}
          optionsBar={<PlanOptionsBar plans={set.plans} activeId={set.activeId} busy={false}
            onSwitch={id => edit(switchOption(set, id))} onDelete={() => edit(deleteOption(set))}
            onCreate={(name, duplicate) => edit(createOption(set, name, duplicate))}
            onRename={name => edit(renameOption(set, name))} onCompare={() => setComparing(true)} />} />}
  </>
}
