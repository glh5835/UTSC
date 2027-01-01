import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { marketReturnFocus } from '../../components/marketReturnFocus'
import { useDataVersion } from '../../data/DataVersionContext'
import type { Opportunity, UtscBundle } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { displayDate } from '../../i18n/displayDate'
import { useMarketBundle } from '../market/useMarketBundle'
import { opportunitySeriesId } from '../weekly/eventUpdates'
import { localDay } from '../opportunities/criteria'
import { opportunityEligibilityNote } from '../opportunities/opportunityCopy'
import { SMALL_SAMPLE_THRESHOLD } from '../market/stats'
import { sourceLink } from './model'
import { homeActions, homeCategories, homeMarket, homeRoles, type HomeMarket, type HomeRole } from './desktopHomeData'
import { labelFor, ACTIVITY_TYPE_LABELS, ROLE_LABELS, TOPIC_LABELS } from '../../data/labels'
import type { MatchReason } from './homeMatch'
import './desktopHome.css'

export const words = {
  zh: {
    study: '我读', now: '现在', want: '以后想做',
    unknownMajor: '专业未确定', unknownYear: '年级未确定', unknownRole: '方向未确定',
    majors: ['计算机科学', '统计', '数学'], years: ['大一', '大二', '大三', '大四', '大五及以上'],
    intro: '点击黄色文字，换成你的情况。',
    next: '你的下一步', courses: '课程探索', skills: "可以先了解的技能", opportunity: '近期实践',
    courseNote: "课程级别参考，非必修清单或选课保证。",
    courseEmpty: '未找到可确认的课程候选，先看看课程关系图。',
    skillNone: '暂无可确认的技能候选，先浏览学习资源。',
    sampleCaution: "样本较少，仅供探索。",
    opportunityNote: "日期与资格请按原帖核对；不保证名额。",
    opportunityEmpty: "暂无可确认的近期活动，查看全部机会。", dataUnavailable: '数据暂不可用；请打开对应页面查看状态。',
    openCourses: '查看课程关系', openSkills: '查找学习资源', openOpportunity: '查看实践机会',
    sectionMarket: '这类工作的市场怎么样？', marketIntro: '官方统计 · 加拿大全国',
    change: '最近四季度平均职位空缺 vs 前四季度', missing: '暂无数据', periodUnavailable: '比较期间或数据不完整',
    average: '平均招聘时薪', entry: '入门招聘时薪', vacancy: '季度职位空缺',
    caution: 'D/E 数据质量较低，仅供参考；缺失值不连线。',
    officialBasis: '官方 NOC 2021 职业统计，与网站招聘样本独立。不是就业概率或录用保证。',
    from: '起始', to: '最新', dataTable: '查看季度数字', direct: '对口专业', related: '相关专业', exploreRole: '职业探索',
    moreMarket: '查看完整市场概览', source: '来源', released: '发布',
    chooseMajor: '选择专业', chooseYear: '选择年级', chooseRole: '选择职业方向',
    roleCards: '官方职业大类', chart: '季度职位空缺折线图', noDate: '日期待核实',
    samplePreview: '当前为模拟数据预览；课程校历与官方就业数据按各自来源标注。',
    electiveNote: "高年级开放选修参考；非必修，请核对校历与资格。",
    either: "与 {course} 二选一",
    sourceCourse: "推荐课程会用到",
    careerCourse: '和这个方向相关', starterSkill: '常见入门技能', matchMajor: '专业相关社团', matchUpcoming: '近期活动', ongoing: '长期开放', until: '截止 ',
    sampleCount: "{d} 份岗位里 {n} 份提到",
    sourceSample: "全站招聘样本",
    skillNote: '根据推荐课程和全站招聘样本挑选，仅供参考。', roleSampleNote: '按本站收集的 {d} 份{role}岗位统计，不是职业要求。', starterNote: '由编辑挑选，不是统计结果。目前有 {d} 份可分析的{role}岗位，满 {min} 份后按岗位统计排序。',
    officialClass: '官方职业大类', belongs: '你选的{role}属于这一类。', belongsElsewhere: '你选的{role}属于“{category}”。', includes: '包含岗位：', ownCategory: '你的方向', officialNote: '官方按职业大类统计，不细分到单个岗位。',
    deadline: "截止",
    eligibility: "适用人群",
    register: "报名链接",
    original: "原帖",
    openPlanner: "打开选课计划",
    calendar: "专业校历",
  },
  en: {
    study: 'I study', now: 'I am in', want: 'I want to become',
    unknownMajor: 'Undecided major', unknownYear: 'Undecided year', unknownRole: 'Undecided career',
    majors: ['Computer science', 'Statistics', 'Mathematics'], years: ['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5 or later'],
    intro: 'Change the gold words to fit your situation.',
    next: 'Your next steps', courses: 'Explore courses', skills: "Skills worth exploring", opportunity: 'Upcoming opportunities',
    courseNote: "Calendar level examples, not required courses or enrolment guarantees.",
    courseEmpty: 'No confirmed course candidates. Explore the course map.',
    skillNone: 'No confirmed skill candidates. Browse learning resources.',
    sampleCaution: "Small sample; for exploration only.",
    opportunityNote: "Check dates and eligibility at the source; places are not guaranteed.",
    opportunityEmpty: "No confirmed upcoming event. Explore all opportunities.", dataUnavailable: 'Data temporarily unavailable; open the relevant page for its status.',
    openCourses: 'Explore course relationships', openSkills: 'Find learning resources', openOpportunity: 'Explore opportunities',
    sectionMarket: 'How is the market for this type of work?', marketIntro: 'Official statistics · Canada',
    change: 'Average vacancies, latest four quarters vs previous four', missing: 'Not available', periodUnavailable: 'Incomplete comparison periods or data',
    average: 'Average offered hourly wage', entry: 'Entry-level offered hourly wage', vacancy: 'Quarterly vacancies',
    caution: 'D/E data are low-reliability estimates; gaps are not connected.',
    officialBasis: 'Official NOC 2021 statistics, separate from site-collected jobs. Not a hiring probability or guarantee.',
    from: 'First', to: 'Latest', dataTable: 'View quarterly values', direct: 'Good match for your major', related: 'Related field', exploreRole: 'Explore occupation',
    moreMarket: 'Open the full market overview', source: 'Source', released: 'Released',
    chooseMajor: 'Choose a major', chooseYear: 'Choose a year', chooseRole: 'Choose a career direction',
    roleCards: 'Official categories', chart: 'Quarterly vacancies line chart', noDate: 'Date needs verification',
    samplePreview: 'The current bundle is simulated. Calendar and official employment data have their own sources.',
    electiveNote: "Upper-level open electives; not required courses. Check the calendar and eligibility.",
    either: "Choose this course or {course}, not both",
    sourceCourse: "Used in suggested courses",
    careerCourse: 'Fits this direction', starterSkill: 'Common starting skill', matchMajor: 'Club in your field', matchUpcoming: 'Coming up', ongoing: 'Open now', until: 'Due ',
    sampleCount: "In {n} of {d} postings",
    sourceSample: "Site-wide sample",
    skillNote: 'Chosen from suggested courses and the site-wide job sample, as a guide.', roleSampleNote: 'Ranked by {d} {role} postings collected by this site; not a job requirement.', starterNote: 'Chosen by our editors, not measured. There are {d} analyzable {role} postings so far; ranking starts at {min}.',
    officialClass: 'Official category', belongs: 'Your choice, {role}, belongs to this category.', belongsElsewhere: 'Your choice, {role}, belongs to “{category}”.', includes: 'Includes: ', ownCategory: 'Your direction', officialNote: 'Official figures cover whole occupation categories, not single roles.',
    deadline: "Deadline",
    eligibility: "Eligibility",
    register: "Registration",
    original: "Original post",
    openPlanner: "Open course plan",
    calendar: "Program calendar",
  },
  fr: {
    study: "J’étudie", now: 'je suis en', want: 'je veux devenir',
    unknownMajor: 'Domaine indécis', unknownYear: 'Année indécise', unknownRole: 'Projet indécis',
    majors: ['Informatique', 'Statistique', 'Mathématiques'], years: ['1re année', '2e année', '3e année', '4e année', '5e année ou plus'],
    intro: 'Modifiez les mots dorés selon votre situation.',
    next: 'Vos prochaines étapes', courses: 'Explorer les cours', skills: "Compétences à découvrir", opportunity: 'Occasions à venir',
    courseNote: "Exemples par niveau; ni cours obligatoires ni inscription garantie.",
    courseEmpty: 'Aucun cours candidat confirmé. Consultez la carte des cours.',
    skillNone: 'Aucune compétence candidate confirmée. Consultez les ressources.',
    sampleCaution: "Petit échantillon, à titre exploratoire.",
    opportunityNote: "Vérifiez les dates et conditions à la source; aucune place garantie.",
    opportunityEmpty: "Aucune activité prochaine confirmée. Explorez toutes les occasions.", dataUnavailable: 'Données temporairement indisponibles; consultez la page correspondante.',
    openCourses: 'Explorer les liens entre cours', openSkills: 'Trouver des ressources', openOpportunity: 'Explorer les occasions',
    sectionMarket: 'Comment se porte le marché pour ce type de travail ?', marketIntro: 'Statistiques officielles · Canada',
    change: 'Moyenne des postes vacants, quatre derniers trimestres contre les quatre précédents', missing: 'Indisponible', periodUnavailable: 'Périodes ou données incomplètes',
    average: 'Salaire horaire moyen offert', entry: 'Salaire horaire débutant offert', vacancy: 'Postes vacants par trimestre',
    caution: 'Estimations D/E peu fiables; les lacunes restent visibles.',
    officialBasis: 'Statistiques officielles CNP 2021, distinctes des offres du site. Aucune probabilité ni garantie d’embauche.',
    from: 'Premier', to: 'Dernier', dataTable: 'Voir les chiffres trimestriels', direct: 'Bien adapté à votre domaine', related: 'Domaine connexe', exploreRole: 'Explorer la profession',
    moreMarket: 'Ouvrir le panorama complet du marché', source: 'Source', released: 'Publication',
    chooseMajor: 'Choisir un domaine', chooseYear: 'Choisir une année', chooseRole: 'Choisir une profession',
    roleCards: 'Catégories officielles', chart: 'Courbe des postes vacants par trimestre', noDate: 'Date à vérifier',
    samplePreview: 'Le jeu actuel est simulé. Le calendrier et les statistiques officielles ont leurs propres sources.',
    electiveNote: "Cours au choix de niveau avancé, non obligatoires; vérifiez le calendrier et l’admissibilité.",
    either: "Choisir ce cours ou {course} (un seul)",
    sourceCourse: "Vu dans les cours proposés",
    careerCourse: 'Lié à ce projet', starterSkill: 'Compétence de base courante', matchMajor: 'Club de votre domaine', matchUpcoming: 'À venir', ongoing: 'Ouvert', until: 'Avant le ',
    sampleCount: "Dans {n} offres sur {d}",
    sourceSample: "Échantillon global",
    skillNote: 'Choix selon les cours proposés et l’échantillon global, à titre indicatif.', roleSampleNote: 'Classement selon {d} offres recueillies par le site ({role}); pas une exigence du métier.', starterNote: 'Choix de la rédaction, sans mesure. {d} offres analysables pour l’instant ({role}); le classement commence à {min}.',
    officialClass: 'Catégorie officielle', belongs: 'Votre choix ({role}) fait partie de cette catégorie.', belongsElsewhere: 'Votre choix ({role}) fait partie de « {category} ».', includes: 'Comprend : ', ownCategory: 'Votre choix', officialNote: 'Les chiffres officiels portent sur des catégories entières, pas sur un poste précis.',
    deadline: "Date limite",
    eligibility: "Admissibilité",
    register: "Inscription",
    original: "Publication originale",
    openPlanner: "Ouvrir le plan d’études",
    calendar: "Calendrier du programme",
  },
}
type Copy = typeof words.en
type Series = HomeMarket['series']
const MAJORS = ['computer_science', 'statistics', 'mathematics']
const YEARS = ['1', '2', '3', '4', '5']
const SELECT_MAJOR = 'homeMajor', SELECT_YEAR = 'homeYear', SELECT_ROLE = 'homeRole'
export type BundleSource = { phase: string; bundle: UtscBundle | null; stale?: boolean }
type Selection = { major: string; year: string; role: string }

function sourceOf(result: ReturnType<typeof useMarketBundle>): BundleSource {
  return { phase: result.phase.phase, bundle: result.phase.phase === 'ok' ? result.phase.bundle : null, stale: !!result.stale?.stale }
}
/** Reuse one validated request for each URL; separate demo fixtures remain separate. */
function ExtraSource({ url, children }: { url: string; children: (source: BundleSource) => ReactNode }) {
  return children(sourceOf(useMarketBundle(url)))
}
function Source({ url, known, children }: {
  url: string; known: ReadonlyMap<string, BundleSource>; children: (source: BundleSource) => ReactNode
}) {
  const reused = known.get(url)
  return reused ? children(reused) : <ExtraSource url={url}>{children}</ExtraSource>
}
export function formatChange(value: number | null, lang: string, missing: string) {
  return value == null ? missing : new Intl.NumberFormat(lang, {
    style:'percent', maximumFractionDigits:1, signDisplay:'exceptZero',
  }).format(value/100)
}
export function formatWage(value: number | null, lang: string, missing: string) {
  return value == null ? missing : new Intl.NumberFormat(lang, { minimumFractionDigits:2,maximumFractionDigits:2 }).format(value)
}
/** Exact quarterly measured values; never join across missing quarters. */
export function TrendChart({ series, label, spark = false }: { series: Series; label: string; spark?: boolean }) {
  const w=spark?180:660, h=spark?48:216, pad=spark?4:15
  const max=Math.max(1,...series.flatMap(q=>q.vacancies==null?[]:[q.vacancies]))
  const points=series.map((q,i)=>({...q,x:pad+(w-2*pad)*(series.length===1?.5:i/Math.max(1,series.length-1)),
    y:q.vacancies==null?null:h-pad-(h-2*pad)*q.vacancies/max}))
  const segments:{x:number;y:number}[][]=[]
  let segment:{x:number;y:number}[]=[]
  points.forEach(p=>{if(p.y==null){if(segment.length)segments.push(segment);segment=[]}else segment.push({x:p.x,y:p.y})})
  if(segment.length)segments.push(segment)
  if(!segments.length)return null
  return <svg className={spark?'dh-spark':'dh-chart'} viewBox={'0 0 '+w+' '+h} role={spark?undefined:'img'} aria-hidden={spark||undefined} aria-label={spark?undefined:label}>
    {!spark&&[0,.33,.66,1].map(n=><line key={n} x1={pad} x2={w-pad} y1={pad+(h-2*pad)*n} y2={pad+(h-2*pad)*n} className="dh-chart-grid"/>)}
    {!spark&&segments.filter(s=>s.length>1).map((s,i)=><polygon key={i} className="dh-chart-area" points={[s[0].x+','+(h-pad),...s.map(p=>p.x+','+p.y),s.at(-1)!.x+','+(h-pad)].join(' ')}/>)}
    {segments.map((s,i)=><polyline key={i} points={s.map(p=>p.x+','+p.y).join(' ')} fill="none" className="dh-chart-line" strokeLinecap="round" strokeLinejoin="round"/>)}
    {points.map(q=>q.y==null?null:<circle key={q.quarter} cx={q.x} cy={q.y} r={spark?1.8:4.5} className={'dh-chart-dot'+(['D','E'].includes(q.quality??'')?' dh-chart-dot--caution':'')}>
      {!spark&&<title>{q.quarter+': '+q.vacancies+' '+(q.quality??'')}</title>}</circle>)}
  </svg>
}
function GoldSelect({label,value,options,onChange}:{label:string;value:string;options:{value:string;label:string}[];onChange:(v:string)=>void}) {
  return <span className="dh-select-wrap"><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
    {options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
  </select><svg aria-hidden="true" viewBox="0 0 20 12" className="dh-chevron"><path d="M2 2 10 10 18 2" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
}
/** Official categories, not our roles: a card changes only this section, never the choice above. */
function MarketPreview({roles,selection,selected,copy}:{roles:HomeRole[];selection:Selection;selected:HomeRole;copy:Copy}) {
  const {lang}=useLanguage(), location=useLocation()
  const locale={zh:'zh-CN',en:'en-CA',fr:'fr-CA'}[lang]
  const [shown,setShown]=useState(selected.occupation.noc_2021)
  const market=useMemo(()=>homeMarket(shown),[shown])
  const official=(o:HomeMarket['occupation'])=>lang==='zh'?o.name_zh:o.name_en
  const list=(items:HomeRole[])=>items.map(role=>labelFor(ROLE_LABELS,role.id,lang)).join(lang==='zh'?'、':', ')
  const whole=(n:number|null)=>n==null?copy.missing:new Intl.NumberFormat(locale,{maximumFractionDigits:0}).format(n)
  const categories=homeCategories(roles)
  const own=categories.find(category=>category.roles.includes(selected))!
  const cards=categories.indexOf(own)<5?categories.slice(0,5):[...categories.slice(0,4),own]
  const current=categories.find(category=>category.occupation.noc_2021===shown)??own
  const values=market?.series.filter(q=>q.vacancies!==null)??[]
  const first=values[0],latest=values.at(-1)
  return <section className="dh-market dh-section" aria-labelledby="dh-market-heading">
    <header className="dh-section-head">
      <div><p className="dh-kicker">{copy.marketIntro}</p><h2 id="dh-market-heading">{copy.sectionMarket}</h2></div>
      <Link className="ov-market-entry dh-market-more" to="/market?view=official" onClick={e=>marketReturnFocus.remember(location,history.state?.idx,e,e.currentTarget.target)}>{copy.moreMarket} <span aria-hidden="true">↗</span></Link>
    </header>
    {market?<div className="dh-market-detail dh-result" key={shown}>
      <div className="dh-metrics">
        <p className="dh-micro">{copy.officialClass}</p>
        <h3>{official(market.occupation)}</h3>
        {selection.role&&<p className="dh-belongs">{(current===own?copy.belongs:copy.belongsElsewhere).replace('{role}',labelFor(ROLE_LABELS,selected.id,lang)).replace('{category}',official(own.occupation))}</p>}
        <p className="dh-period">{copy.includes+list(current.roles)} · NOC {market.occupation.noc_2021}</p>
        <strong className={'dh-change'+(market.change==null?' dh-change--empty':'')}>{formatChange(market.change,locale,copy.missing)}{market.change!==null&&market.lowQuality&&<sup>*</sup>}</strong>
        <p className="dh-change-label">{copy.change}</p>
        <p className="dh-period">{market.previousFrom&&market.previousTo&&market.changeFrom&&market.changeTo
          ? market.previousFrom+' – '+market.previousTo+' / '+market.changeFrom+' – '+market.changeTo : copy.periodUnavailable}</p>
        <dl className="dh-wages">
          <div><dt>{copy.entry}</dt><dd>{formatWage(market.entryWage,locale,copy.missing)}{market.entryWage!=null&&<small> CAD/h</small>}</dd></div>
          <div><dt>{copy.average}</dt><dd>{formatWage(market.averageWage,locale,copy.missing)}{market.averageWage!=null&&<small> CAD/h{market.averageWageQuality&&['D','E'].includes(market.averageWageQuality)?' · '+market.averageWageQuality:''}</small>}</dd></div>
        </dl>
        {market.lowQuality&&<p className="dh-inline-caution">* {copy.caution}</p>}
      </div>
      <figure className="dh-plot">
        <figcaption>{copy.vacancy} · {market.series[0]?.quarter??'—'} – {market.series.at(-1)?.quarter??'—'}</figcaption>
        {values.length?<TrendChart series={market.series} label={copy.chart+': '+official(market.occupation)}/>:<p className="dh-empty">{copy.missing}</p>}
        {first&&latest&&<div className="dh-chart-caption"><span>{copy.from} · {first.quarter}<strong>{whole(first.vacancies)}</strong></span><span>{copy.to} · {latest.quarter}<strong>{whole(latest.vacancies)}</strong></span></div>}
        {market.series.length>0&&<details className="dh-quarter-details"><summary>{copy.dataTable}</summary><ul>{market.series.map(q=><li key={q.quarter}><span>{q.quarter}</span><b>{whole(q.vacancies)} {q.quality?' · '+q.quality:''}</b></li>)}</ul></details>}
      </figure>
    </div>:<p className="dh-empty" role="status">{copy.missing}</p>}
    <div className="dh-role-cards" role="group" aria-label={copy.roleCards}>
      {cards.map(category=>{
        const noc=category.occupation.noc_2021, row=homeMarket(noc)
        return <button type="button" key={noc} aria-pressed={noc===shown} onClick={()=>setShown(noc)} className="dh-role-card">
          <small>{selection.role&&category===own?copy.ownCategory:category.relation==='direct'?copy.direct:category.relation==='related'?copy.related:copy.exploreRole}</small><strong>{official(category.occupation)}</strong><small>{copy.includes+list(category.roles)}</small>
          {row&&<TrendChart series={row.series} label="" spark/>}
          <span className={'dh-role-change'+(row?.change!=null&&row.change<0?' dh-role-change--negative':'')}>{formatChange(row?.change??null,locale,copy.missing)}{row?.lowQuality?' *':''}</span>
        </button>
      })}
    </div>
    <div className="dh-data-source">
      {market&&<><p>{copy.source}: <a href={market.source.url} target="_blank" rel="noreferrer">Statistics Canada · 14-10-0443-01</a>{market.source.releasedOn&&' · '+copy.released+' '+displayDate(market.source.releasedOn,lang)}</p>
      <p>{lang==='zh'?market.occupation.major_note_zh:market.occupation.major_note_en}</p></>}
      <p>{copy.officialNote}</p><p>{copy.officialBasis}</p>{cards.some(category=>homeMarket(category.occupation.noc_2021)?.lowQuality)&&<p>* {copy.caution}</p>}
    </div>
  </section>
}

type WeeklySlot = (recentSeriesIds: readonly string[]) => ReactNode
export type HomeLayoutProps = { market: BundleSource; demo: boolean; renderWeekly?: WeeklySlot }
export interface HomeSourcesProps {
  renderWeekly?: WeeklySlot
  marketSource:BundleSource;courseSource:BundleSource;pathwaySource:BundleSource;opportunitySource:BundleSource;demo:boolean
}
/** One selection and one set of recommendations; the desktop and phone layouts only arrange them. */
export function useHome({marketSource,courseSource,pathwaySource,opportunitySource,demo}:HomeSourcesProps) {
  const {lang,t}=useLanguage(), {config}=useDataVersion()
  const copy=words[lang]
  const [params,setParams]=useSearchParams()
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{const timer=window.setInterval(()=>setNow(new Date()),60000);return()=>window.clearInterval(timer)},[])
  const rawMajor=params.get(SELECT_MAJOR)??'statistics',rawYear=params.get(SELECT_YEAR)??'2'
  const major=MAJORS.includes(rawMajor)?rawMajor:'',year=YEARS.includes(rawYear)?rawYear:''
  const roles=useMemo(()=>homeRoles(major),[major])
  const rawRole=params.get(SELECT_ROLE)??'data_scientist'
  const chosen=roles.find(item=>item.id===rawRole)
  const role=chosen?.id??'', preview=chosen??roles[0]
  const selection={major,year,role}
  const actions=useMemo(()=>homeActions(marketSource.bundle,major,year,role,demo,now,{
    courses:courseSource.bundle,pathways:pathwaySource.bundle,opportunities:opportunitySource.bundle,opportunityReviews:config.opportunityReviews,
  }),[marketSource.bundle,courseSource.bundle,pathwaySource.bundle,opportunitySource.bundle,config.opportunityReviews,major,year,role,demo,now])
  function update(key:string,value:string) {
    const next=new URLSearchParams(params)
    next.set(key,value)
    setParams(next,{replace:true})
  }
  const reasonLabel = (event: Opportunity, reason: MatchReason) => {
    if (reason === 'major') return copy.matchMajor
    if (reason !== 'upcoming') return labelFor(TOPIC_LABELS, reason, lang)
    const type = event.activity_type_ids.find(id => id !== 'other' && Object.hasOwn(ACTIVITY_TYPE_LABELS, id))
    return type ? labelFor(ACTIVITY_TYPE_LABELS, type, lang) : copy.matchUpcoming
  }
  const actionKey=major+'|'+year+'|'+role
  const skillMeta=(skill:typeof actions.skills[number])=>[
    skill.basis==='starter'?copy.starterSkill:skill.basis==='course-candidates'?copy.sourceCourse
      :skill.d>0?copy.sampleCount.replace('{n}',String(skill.n)).replace('{d}',String(skill.d)):copy.sourceSample,
    skill.inCourses&&skill.basis!=='course-candidates'?copy.sourceCourse:'',
  ].filter(Boolean).join(' · ')
  const skillNote=(actions.skills[0]?.basis==='role-sample'?copy.roleSampleNote:actions.skills[0]?.basis==='starter'?copy.starterNote:copy.skillNote)
    .replace('{d}',String(actions.roleSampleD??0)).replace('{min}',String(SMALL_SAMPLE_THRESHOLD)).replace('{role}',labelFor(ROLE_LABELS,role,lang))
  const courseLink=actions.programId?'/course-map?'+new URLSearchParams({program:actions.programId}):'/course-map'
  const skillWithResource=actions.skills.find(s=>s.resourceCount>0)
  const skillLink=actions.resourceCount!==null&&skillWithResource?'/resources?'+new URLSearchParams({skill:skillWithResource.id}):'/resources'
  const loadingSkills=pathwaySource.phase==='loading'||courseSource.phase==='loading'||(actions.skills.length<3&&marketSource.phase==='loading')
  const eventDate=(event:Opportunity,field:'start'|'deadline')=>{
    const precision=field==='start'?event.start_precision:event.deadline_precision
    const day=field==='start'?event.start_date:event.deadline_date
    const at=field==='start'?event.start_at:event.deadline_at
    if(precision==='date'&&day)return displayDate(day,lang)
    if(precision!=='datetime'||!at||!Number.isFinite(Date.parse(at)))return null
    const date=new Date(at)
    if(field==='start')return displayDate(localDay(date,event.timezone??'America/Toronto'),lang)
    try{return new Intl.DateTimeFormat({zh:'zh-CN',en:'en-CA',fr:'fr-CA'}[lang],{dateStyle:'medium',timeStyle:'short',timeZone:event.timezone??'UTC'}).format(date)}
    catch{return displayDate(localDay(date,'UTC'),lang)+' UTC'}
  }
  const unavailable=(source:BundleSource)=>source.phase!=='ok'||source.bundle?.manifest.run_status==='failed'
  const relevant=[marketSource,courseSource,pathwaySource,opportunitySource]
  const partial=relevant.some(s=>s.bundle?.manifest.run_status==='partial')
  const stale=relevant.some(s=>s.stale)
  const liveSummary=[copy.courses+': '+(actions.courses.length||copy.missing),copy.skills+': '+(actions.skills.length||copy.missing),copy.opportunity+': '+(actions.opportunities.length||copy.missing)].join(' · ')
  const sentence=<>
    <span>{copy.study} <GoldSelect label={copy.chooseMajor} value={major} onChange={v=>update(SELECT_MAJOR,v)} options={[...MAJORS.map((id,i)=>({value:id,label:copy.majors[i]})),{value:'',label:copy.unknownMajor}]}/></span>
    {' '}<span>{copy.now} <GoldSelect label={copy.chooseYear} value={year} onChange={v=>update(SELECT_YEAR,v)} options={[...YEARS.map((id,i)=>({value:id,label:copy.years[i]})),{value:'',label:copy.unknownYear}]}/></span>
    <span className="dh-intent">{copy.want} <GoldSelect label={copy.chooseRole} value={role} onChange={v=>update(SELECT_ROLE,v)} options={[{value:'',label:copy.unknownRole},...roles.map(item=>({value:item.id,label:labelFor(ROLE_LABELS,item.id,lang)}))]}/></span>
  </>
  return {lang,t,copy,selection,roles,preview,actions,sentence,actionKey,reasonLabel,skillMeta,skillNote,courseLink,skillLink,
    loadingSkills,eventDate,unavailable,partial,stale,liveSummary}
}
/** Only release the weekly rows when we know which series the current layout actually shows. */
export function homeWeeklySlot(props: HomeSourcesProps, shown: readonly Opportunity[]) {
  return props.opportunitySource.phase !== 'loading' && props.renderWeekly?.(shown.map(opportunitySeriesId))
}
function DesktopContent(props:HomeSourcesProps) {
  const {marketSource,courseSource,pathwaySource,opportunitySource,demo}=props
  const {t,copy,selection,roles,preview,actions,sentence,actionKey,reasonLabel,skillMeta,skillNote,courseLink,skillLink,
    loadingSkills,eventDate,unavailable,partial,stale,liveSummary}=useHome(props)
  return <><div className="desktop-home">
    <section className="dh-hero dh-section" aria-labelledby="dh-hero-heading">
      <div className="dh-hero-inner">
        <div className="dh-lead">
        <p className="dh-kicker dh-tagline">{t('app.tagline')}</p>
        <h1 id="dh-hero-heading">{sentence}</h1>
        <p className="dh-intro">{copy.intro}</p>
        </div>
        <section className="dh-next" aria-label={copy.next}>
          <svg viewBox="0 0 1000 320" preserveAspectRatio="none" aria-hidden="true" className="dh-trajectory"><path d="M-60 270C-30 267 -3 263 25.7 260C139 246 252 231 365 204C478 177 592 129 705 92C818 55 940 18 1060 -32" vectorEffect="non-scaling-stroke"/></svg>
          <div className="dh-action-grid">
            <article className="dh-action">
              <h2>{copy.courses}</h2><div key={'courses'+actionKey} className="dh-result">
                {actions.courses.length?<><ul className="dh-course-list dh-three-rows">{actions.courses.map(c=><li key={c.id}>
                  <a href={c.officialUrl} target="_blank" rel="noreferrer"><strong>{c.id}</strong><span>{c.title}</span></a>
                  {(c.careerMatch||c.alternatives.length>0)&&<small className="dh-row-meta">{[c.careerMatch&&copy.careerCourse,
                    c.alternatives.length>0&&copy.either.replace('{course}',c.alternatives.join(' / '))].filter(Boolean).join(' · ')}</small>}
                </li>)}</ul><p>{actions.courses.some(c=>c.openElective)?copy.electiveNote:copy.courseNote}{actions.programUrl&&<> <a href={actions.programUrl} target="_blank" rel="noreferrer">{copy.calendar}</a></>}</p></>:<p>{copy.courseEmpty}</p>}
              </div><div className="dh-course-actions"><Link className="dh-action-link" to={courseLink}>{copy.openCourses}<span aria-hidden="true">→</span></Link>
                <Link className="dh-action-link" to="/planner">{copy.openPlanner}<span aria-hidden="true">→</span></Link></div>
            </article>
            <article className="dh-action">
              <h2>{copy.skills}</h2><div key={'skills'+actionKey} className="dh-result">
                {loadingSkills?<p role="status">{t('market.loading')}</p>:actions.skills.length?<><ul className="dh-skill-list dh-three-rows">{actions.skills.map(s=><li key={s.id}>
                  <strong>{s.label}</strong><small className="dh-row-meta">{skillMeta(s)}</small>
                  {(s.basis==='site-sample'||s.basis==='role-sample')&&s.d>0&&<span className="dh-skill-bar" aria-hidden="true"><span style={{width:s.n/s.d*100+'%'}}/></span>}
                </li>)}</ul><p>{skillNote}{actions.skillSampleD!==null&&actions.skillSampleD>0&&actions.skillSampleD<20?' '+copy.sampleCaution:''}</p>
                </>:<p>{[marketSource,courseSource,pathwaySource].some(unavailable)?copy.dataUnavailable:copy.skillNone}</p>}
              </div><Link className="dh-action-link" to={skillLink}>{copy.openSkills}<span aria-hidden="true">→</span></Link>
            </article>
            <article className="dh-action">
              <h2>{copy.opportunity}</h2><div key={'opportunity'+actionKey} className="dh-result">
                {opportunitySource.phase==='loading'?<p role="status">{t('market.loading')}</p>:actions.opportunities.length?<><ul className="dh-event-list dh-three-rows">{actions.opportunities.map(event=>{
                  const href=sourceLink(event.registration_url)??sourceLink(event.source_url), deadline=eventDate(event,'deadline')
                  const eligibility=opportunityEligibilityNote(event)
                  return <li key={event.opportunity_id}>
                    <a href={href!} target="_blank" rel="noreferrer" title={sourceLink(event.registration_url)?copy.register:copy.original}><strong>{event.kind==='event'?eventDate(event,'start')??copy.noDate:deadline?copy.until+deadline:copy.ongoing}</strong><span>{event.title}</span></a>
                    <small className="dh-row-meta">{reasonLabel(event, actions.opportunityReasons[event.opportunity_id])}{deadline&&event.kind==='event'?' · '+copy.deadline+': '+deadline:''}</small>
                    {eligibility&&<small className="dh-row-meta dh-event-eligibility">{copy.eligibility}: {eligibility.replace(/^Eligibility:\s*/i,'')}</small>}
                  </li>
                })}</ul><p>{copy.opportunityNote}</p></>:<p>{unavailable(opportunitySource)?copy.dataUnavailable:copy.opportunityEmpty}</p>}
              </div><Link className="dh-action-link" to="/opportunities">{copy.openOpportunity}<span aria-hidden="true">→</span></Link>
            </article>
          </div>
          <span className="dh-sr" role="status" aria-live="polite">{liveSummary}</span>
        </section>
        {demo&&<p className="dh-demo-note">{copy.samplePreview}</p>}
        {partial&&<p className="dh-demo-note" role="note">{t('market.partialBanner')}</p>}
        {stale&&<p className="dh-demo-note" role="note">{t('overview.older')}</p>}
      </div>
    </section>
    <MarketPreview key={selection.major+'|'+selection.role} roles={roles} selection={selection} selected={preview} copy={copy}/>

  </div>{homeWeeklySlot(props, actions.opportunities)}</>
}
/** Loads each bundle once, whichever layout shows it. */
export function HomeSources({market,demo,children}:{market:BundleSource;demo:boolean;children:(sources:HomeSourcesProps)=>ReactNode}) {
  const {config}=useDataVersion()
  const initial=new Map([[config.marketBundlePath,market]])
  const opportunityPath=config.opportunitiesBundlePath??config.pathwaysBundlePath
  return <Source url={config.courseBundlePath} known={initial}>{course=>
    <Source url={config.pathwaysBundlePath} known={new Map([...initial,[config.courseBundlePath,course]])}>{pathway=>
      <Source url={opportunityPath} known={new Map([...initial,[config.courseBundlePath,course],[config.pathwaysBundlePath,pathway]])}>{opportunity=>
        children({marketSource:market,courseSource:course,pathwaySource:pathway,opportunitySource:opportunity,demo})
      }</Source>
    }</Source>
  }</Source>
}
export function DesktopHome({market,demo,renderWeekly}:HomeLayoutProps) {
  return <HomeSources market={market} demo={demo}>{sources=><DesktopContent {...sources} renderWeekly={renderWeekly}/>}</HomeSources>
}
