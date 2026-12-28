import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { marketReturnFocus } from '../../components/marketReturnFocus'
import { useDataVersion } from '../../data/DataVersionContext'
import type { UtscBundle } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { displayDate } from '../../i18n/displayDate'
import { useMarketBundle } from '../market/useMarketBundle'
import { localDay } from '../opportunities/criteria'
import { homeActions, homeMarket, homeOccupations, type HomeMarket } from './desktopHomeData'
import './desktopHome.css'

const words = {
  zh: {
    explore: '探索你的大学与职业路线', study: '我读', now: '现在', want: '以后想做',
    unknownMajor: '专业未确定', unknownYear: '年级未确定', unknownRole: '方向未确定',
    majors: ['计算机科学', '统计', '数学'], years: ['大一', '大二', '大三', '大四', '大五及以上'],
    intro: '点击黄色文字，换成你的情况。初始选择仅作示例，不会修改个人资料。',
    next: '你的下一步', courses: '课程探索', skills: '本阶段先学', opportunity: '近期实践',
    courseNote: '按校历课程级别探索；不代表必修、开课时间或选课资格。',
    courseEmpty: '未找到可确认的课程候选，先看看课程关系图。',
    skillCourse: '来自候选课程技能映射，并非目标职业的录用要求。',
    skillSample: '来自网站招聘样本（全站默认筛选），不是所选 NOC 的技能需求。',
    skillNone: '暂无可确认的技能候选，先浏览学习资源。',
    sampleBasis: '可分析岗位描述', sampleCaution: '样本较少，仅用于探索。', resourcesAvailable: '项相关资源',
    opportunityNote: '按公开日期核对，非职业匹配保证；请核实活动资格及当前名额。',
    opportunityEmpty: '暂无可确认的近期活动，查看全部机会。', dataUnavailable: '数据暂不可用；请打开对应页面查看状态。',
    openCourses: '查看课程关系', openSkills: '查找学习资源', openOpportunity: '查看实践机会',
    sectionMarket: '这个方向的市场怎么样？', marketIntro: '官方职业分类 · 加拿大全国',
    preview: '探索预览', selectedRole: '当前探索方向',
    change: '最近四季度平均职位空缺 vs 前四季度', missing: '暂无数据', periodUnavailable: '比较期间或数据不完整',
    average: '平均招聘时薪', entry: '入门招聘时薪', vacancy: '季度职位空缺',
    caution: 'D/E 数据质量较低，仅供参考；缺失值不连线。',
    officialBasis: '官方 NOC 2021 职业统计，与网站招聘样本独立。不是就业概率或录用保证。',
    from: '起始', to: '最新', dataTable: '查看季度数字', direct: '职业说明列出的专业', related: '相关专业', exploreRole: '职业探索',
    moreMarket: '查看完整市场概览', source: '来源', released: '发布',
    desk: '坐下来，先看哪样？', deskIntro: '桌上的东西都能点开，按你的节奏找到下一站。',
    deskCourses: '课程与技能', deskMarket: '市场概览', deskResources: '学习资源', deskOpportunity: '实践机会',
    deskCoursesNote: '查看课程关系，安排选课计划。', deskMarketNote: '探索真实官方就业趋势及岗位样本。',
    deskResourcesNote: '按技能筛选学习资源。', deskOpportunityNote: '查找近期比赛、活动与实践。',
    enter: '进入', sourceNote: '官方职业与网站岗位样本不是一一对应；课程与活动须以来源信息为准。',
    chooseMajor: '选择专业', chooseYear: '选择年级', chooseRole: '选择职业方向',
    roleCards: '相关官方职业方向', chart: '季度职位空缺折线图', noDate: '日期待核实',
    samplePreview: '当前为模拟数据预览；课程校历与官方就业数据按各自来源标注。',
  },
  en: {
    explore: 'Explore your university and career path', study: 'I study', now: 'I am in', want: 'I want to become',
    unknownMajor: 'Undecided major', unknownYear: 'Undecided year', unknownRole: 'Undecided career',
    majors: ['Computer science', 'Statistics', 'Mathematics'], years: ['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5 or later'],
    intro: 'Change the gold words to fit your situation. The initial selection is an example, not a profile update.',
    next: 'Your next steps', courses: 'Explore courses', skills: 'Skills to explore now', opportunity: 'Upcoming opportunities',
    courseNote: 'Explore calendar course levels; not a required-course list, offering date or enrolment guarantee.',
    courseEmpty: 'No confirmed course candidates. Explore the course map.',
    skillCourse: 'Skills mapped from candidate courses, not hire requirements for this occupation.',
    skillSample: 'Site-collected job sample (default site-wide filters), not skill demand for this NOC.',
    skillNone: 'No confirmed skill candidates. Browse learning resources.',
    sampleBasis: 'analyzable descriptions', sampleCaution: 'Small sample; for exploration only.', resourcesAvailable: 'related resources',
    opportunityNote: 'Published dates, not a guaranteed career match. Check eligibility and availability.',
    opportunityEmpty: 'No confirmed upcoming event. Explore all opportunities.', dataUnavailable: 'Data temporarily unavailable; open the relevant page for its status.',
    openCourses: 'Explore course relationships', openSkills: 'Find learning resources', openOpportunity: 'Explore opportunities',
    sectionMarket: 'How is this career market doing?', marketIntro: 'Official occupations · Canada',
    preview: 'Exploration preview', selectedRole: 'Current exploration',
    change: 'Average vacancies, latest four quarters vs previous four', missing: 'Not available', periodUnavailable: 'Incomplete comparison periods or data',
    average: 'Average offered hourly wage', entry: 'Entry-level offered hourly wage', vacancy: 'Quarterly vacancies',
    caution: 'D/E data are low-reliability estimates; gaps are not connected.',
    officialBasis: 'Official NOC 2021 statistics, separate from site-collected jobs. Not a hiring probability or guarantee.',
    from: 'First', to: 'Latest', dataTable: 'View quarterly values', direct: 'Field listed in occupation description', related: 'Related field', exploreRole: 'Explore occupation',
    moreMarket: 'Open the full market overview', source: 'Source', released: 'Released',
    desk: 'Take a seat. What will you explore?', deskIntro: 'Everything on this desk is clickable. Find your next step at your own pace.',
    deskCourses: 'Courses & skills', deskMarket: 'Market overview', deskResources: 'Learning resources', deskOpportunity: 'Opportunities',
    deskCoursesNote: 'Explore course relationships and plan your studies.', deskMarketNote: 'Explore official trends and sampled job postings.',
    deskResourcesNote: 'Find resources by skill.', deskOpportunityNote: 'Discover upcoming competitions, events and practice.',
    enter: 'Explore', sourceNote: 'Official occupations do not map one-to-one to site roles. Confirm course and event details at their sources.',
    chooseMajor: 'Choose a major', chooseYear: 'Choose a year', chooseRole: 'Choose a career direction',
    roleCards: 'Related official occupations', chart: 'Quarterly vacancies line chart', noDate: 'Date needs verification',
    samplePreview: 'The current bundle is simulated. Calendar and official employment data have their own sources.',
  },
  fr: {
    explore: 'Explorez votre parcours universitaire et professionnel', study: "J’étudie", now: 'je suis en', want: 'je veux devenir',
    unknownMajor: 'Domaine indécis', unknownYear: 'Année indécise', unknownRole: 'Projet indécis',
    majors: ['Informatique', 'Statistique', 'Mathématiques'], years: ['1re année', '2e année', '3e année', '4e année', '5e année ou plus'],
    intro: 'Modifiez les mots dorés selon votre situation. La sélection initiale est un exemple, sans modification de votre profil.',
    next: 'Vos prochaines étapes', courses: 'Explorer les cours', skills: 'Compétences à explorer', opportunity: 'Occasions à venir',
    courseNote: 'Niveaux du calendrier, ni liste obligatoire, ni date de cours, ni garantie d’inscription.',
    courseEmpty: 'Aucun cours candidat confirmé. Consultez la carte des cours.',
    skillCourse: 'Compétences associées aux cours candidats, et non exigences d’embauche de cette profession.',
    skillSample: 'Échantillon du site (filtres globaux), pas la demande de compétences de cette CNP.',
    skillNone: 'Aucune compétence candidate confirmée. Consultez les ressources.',
    sampleBasis: 'descriptions analysables', sampleCaution: 'Petit échantillon, à titre exploratoire.', resourcesAvailable: 'ressources associées',
    opportunityNote: 'Dates publiées, sans garantie de correspondance professionnelle. Vérifiez les conditions et les places.',
    opportunityEmpty: 'Aucune activité prochaine confirmée. Explorez toutes les occasions.', dataUnavailable: 'Données temporairement indisponibles; consultez la page correspondante.',
    openCourses: 'Explorer les liens entre cours', openSkills: 'Trouver des ressources', openOpportunity: 'Explorer les occasions',
    sectionMarket: 'Comment évolue ce marché du travail ?', marketIntro: 'Professions officielles · Canada',
    preview: 'Aperçu exploratoire', selectedRole: 'Exploration actuelle',
    change: 'Moyenne des postes vacants, quatre derniers trimestres contre les quatre précédents', missing: 'Indisponible', periodUnavailable: 'Périodes ou données incomplètes',
    average: 'Salaire horaire moyen offert', entry: 'Salaire horaire débutant offert', vacancy: 'Postes vacants par trimestre',
    caution: 'Estimations D/E peu fiables; les lacunes restent visibles.',
    officialBasis: 'Statistiques officielles CNP 2021, distinctes des offres du site. Aucune probabilité ni garantie d’embauche.',
    from: 'Premier', to: 'Dernier', dataTable: 'Voir les chiffres trimestriels', direct: 'Domaine cité par la profession', related: 'Domaine connexe', exploreRole: 'Explorer la profession',
    moreMarket: 'Ouvrir le panorama complet du marché', source: 'Source', released: 'Publication',
    desk: 'Installez-vous. Que voulez-vous explorer ?', deskIntro: 'Tout sur ce bureau est cliquable. Trouvez la prochaine étape à votre rythme.',
    deskCourses: 'Cours et compétences', deskMarket: 'Aperçu du marché', deskResources: 'Ressources', deskOpportunity: 'Occasions',
    deskCoursesNote: 'Explorez les relations entre cours et votre plan.', deskMarketNote: 'Explorez les tendances officielles et les offres recueillies.',
    deskResourcesNote: 'Trouvez des ressources par compétence.', deskOpportunityNote: 'Découvrez concours, événements et expériences.',
    enter: 'Explorer', sourceNote: 'Les professions officielles et les rôles du site ne correspondent pas un à un. Vérifiez les détails auprès des sources.',
    chooseMajor: 'Choisir un domaine', chooseYear: 'Choisir une année', chooseRole: 'Choisir une profession',
    roleCards: 'Professions officielles connexes', chart: 'Courbe des postes vacants par trimestre', noDate: 'Date à vérifier',
    samplePreview: 'Le jeu actuel est simulé. Le calendrier et les statistiques officielles ont leurs propres sources.',
  },
}
type Copy = typeof words.en
type Series = HomeMarket['series']
const MAJORS = ['computer_science', 'statistics', 'mathematics']
const YEARS = ['1', '2', '3', '4', '5']
const SELECT_MAJOR = 'homeMajor', SELECT_YEAR = 'homeYear', SELECT_NOC = 'homeNoc'
type BundleSource = { phase: string; bundle: UtscBundle | null; stale?: boolean }
type Selection = { major: string; year: string; noc: string }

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
function formatChange(value: number | null, lang: string, missing: string) {
  return value == null ? missing : new Intl.NumberFormat(lang, {
    style:'percent', maximumFractionDigits:1, signDisplay:'exceptZero',
  }).format(value/100)
}
function formatWage(value: number | null, lang: string, missing: string) {
  return value == null ? missing : new Intl.NumberFormat(lang, { minimumFractionDigits:2,maximumFractionDigits:2 }).format(value)
}
/** Exact quarterly measured values; never join across missing quarters. */
function TrendChart({ series, label, spark = false }: { series: Series; label: string; spark?: boolean }) {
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
function DeskArt({kind}:{kind:'courses'|'market'|'resources'|'opportunity'}) {
  return <svg viewBox="0 0 220 154" aria-hidden="true" focusable="false" className="dh-desk-art">
    {kind==='courses'&&<g><rect x="42" y="18" width="136" height="131" rx="12" fill="#1855ae"/><rect x="49" y="25" width="122" height="117" rx="7" fill="#f9fbff"/><rect x="83" y="10" width="54" height="22" rx="8" fill="#91b7ed"/>
      {[0,1,2,3].map(i=><g key={i} transform={'translate(0 '+(36+i*26)+')'}><rect x="59" width="17" height="17" rx="3" fill="#dbe8f8"/><path d="M64 8l3 3 5-6" stroke="#285ca8" strokeWidth="2" fill="none"/><rect x="83" width="34" height="16" rx="4" fill={i===1?'#f5ca4e':'#d8e5f5'}/><rect x="123" width="37" height="16" rx="4" fill={i===2?'#5f90dd':'#d8e5f5'}/></g>)}</g>}
    {kind==='market'&&<g><rect x="27" y="22" width="166" height="113" rx="11" fill="#153e80"/><rect x="35" y="30" width="150" height="97" rx="6" fill="#f8fbff"/>
      {[36,51,42,66,75,60,85].map((v,i)=><rect key={i} x={48+i*18} y={116-v} width="12" height={v} rx="2" fill={i===4?'#f5c542':i>4?'#155bc4':'#a6c0e1'}/>)}
      <path d="M16 138h188l-13 12H30z" fill="#6e9cdd"/><path d="M88 138h44l-5 6H93z" fill="#c7def6"/></g>}
    {kind==='resources'&&<g><rect x="36" y="22" width="145" height="28" rx="6" fill="#e8b940"/><rect x="48" y="52" width="139" height="29" rx="6" fill="#9bbbe9"/><rect x="25" y="83" width="147" height="29" rx="6" fill="#f3f6fe" stroke="#a6bad7"/><rect x="36" y="114" width="156" height="32" rx="6" fill="#155bc4"/>
      {[36,67,97,130].map((y,i)=><g key={i} stroke={i===3?'#dceafb':'#31558b'} strokeWidth="3" strokeLinecap="round"><path d={'M'+(i===2?39:54)+' '+y+'h62'}/><path d={'M'+(i===2?39:54)+' '+(y+7)+'h36'} opacity=".55"/></g>)}</g>}
    {kind==='opportunity'&&<g><rect x="33" y="25" width="154" height="122" rx="12" fill="#f9fbff" stroke="#a8bfe0" strokeWidth="2"/><path d="M45 25h130a12 12 0 0 1 12 12v18H33V37a12 12 0 0 1 12-12z" fill="#1658bb"/><path d="M72 19v20m76-20v20" stroke="#193f78" strokeWidth="8" strokeLinecap="round"/>
      {Array.from({length:21},(_,i)=><rect key={i} x={46+i%7*19} y={67+Math.floor(i/7)*24} width="12" height="12" rx="4" fill={[5,11,17].includes(i)?'#efc84d':'#d5e3f2'}/>)}</g>}
  </svg>
}
function GoldSelect({label,value,options,onChange}:{label:string;value:string;options:{value:string;label:string}[];onChange:(v:string)=>void}) {
  return <span className="dh-select-wrap"><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
    {options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
  </select><svg aria-hidden="true" viewBox="0 0 20 12" className="dh-chevron"><path d="M2 2 10 10 18 2" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
}
function MarketPreview({market,occupations,selection,selectedNoc,setNoc,copy}:{
  market:HomeMarket|null;occupations:ReturnType<typeof homeOccupations>;selection:Selection
  selectedNoc:string;setNoc:(v:string)=>void;copy:Copy
}) {
  const {lang}=useLanguage(), location=useLocation()
  const locale={zh:'zh-CN',en:'en-CA',fr:'fr-CA'}[lang]
  const label=(o:HomeMarket['occupation'])=>lang==='zh'?o.name_zh:o.name_en
  const whole=(n:number|null)=>n==null?copy.missing:new Intl.NumberFormat(locale,{maximumFractionDigits:0}).format(n)
  const occupationCards=occupations.slice(0,5)
  const selected=occupations.find(o=>o.noc_2021===selectedNoc)
  const cards=selected&&!occupationCards.some(o=>o.noc_2021===selectedNoc)?[...occupationCards.slice(0,4),selected]:occupationCards
  const values=market?.series.filter(q=>q.vacancies!==null)??[]
  const first=values[0],latest=values.at(-1)
  return <section className="dh-market dh-section" aria-labelledby="dh-market-heading">
    <header className="dh-section-head">
      <div><p className="dh-kicker">{copy.marketIntro}</p><h2 id="dh-market-heading">{copy.sectionMarket}</h2></div>
      <Link className="ov-market-entry dh-market-more" to="/market?view=official" onClick={e=>marketReturnFocus.remember(location,history.state?.idx,e,e.currentTarget.target)}>{copy.moreMarket} <span aria-hidden="true">↗</span></Link>
    </header>
    {market?<div className="dh-market-detail dh-result" key={selectedNoc}>
      <div className="dh-metrics">
        <p className="dh-micro">{selection.noc?copy.selectedRole:copy.preview} · NOC {market.occupation.noc_2021}</p>
        <h3>{label(market.occupation)}</h3>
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
        {values.length?<TrendChart series={market.series} label={copy.chart+': '+label(market.occupation)}/>:<p className="dh-empty">{copy.missing}</p>}
        {first&&latest&&<div className="dh-chart-caption"><span>{copy.from} · {first.quarter}<strong>{whole(first.vacancies)}</strong></span><span>{copy.to} · {latest.quarter}<strong>{whole(latest.vacancies)}</strong></span></div>}
        {market.series.length>0&&<details className="dh-quarter-details"><summary>{copy.dataTable}</summary><ul>{market.series.map(q=><li key={q.quarter}><span>{q.quarter}</span><b>{whole(q.vacancies)} {q.quality?' · '+q.quality:''}</b></li>)}</ul></details>}
      </figure>
    </div>:<p className="dh-empty" role="status">{copy.missing}</p>}
    <div className="dh-role-cards" role="group" aria-label={copy.roleCards}>
      {cards.map(o=>{
        const row=homeMarket(o.noc_2021)
        const direct=selection.major&&(o.direct_majors as readonly string[]).includes(selection.major)
        return <button type="button" key={o.noc_2021} aria-pressed={o.noc_2021===selectedNoc} onClick={()=>setNoc(o.noc_2021)} className="dh-role-card">
          <small>{selection.major?direct?copy.direct:copy.related:copy.exploreRole}</small><strong>{label(o)}</strong>
          {row&&<TrendChart series={row.series} label="" spark/>}
          <span className={'dh-role-change'+(row?.change!=null&&row.change<0?' dh-role-change--negative':'')}>{formatChange(row?.change??null,locale,copy.missing)}{row?.lowQuality?' *':''}</span>
        </button>
      })}
    </div>
    <div className="dh-data-source">
      {market&&<><p>{copy.source}: <a href={market.source.url} target="_blank" rel="noreferrer">Statistics Canada · 14-10-0443-01</a>{market.source.releasedOn&&' · '+copy.released+' '+displayDate(market.source.releasedOn,lang)}</p>
      <p>{lang==='zh'?market.occupation.major_note_zh:market.occupation.major_note_en}</p></>}
      <p>{copy.officialBasis}</p>{cards.some(o=>homeMarket(o.noc_2021)?.lowQuality)&&<p>* {copy.caution}</p>}
    </div>
  </section>
}

function DesktopContent({marketSource,courseSource,pathwaySource,opportunitySource,demo}:{
  marketSource:BundleSource;courseSource:BundleSource;pathwaySource:BundleSource;opportunitySource:BundleSource;demo:boolean
}) {
  const {lang,t}=useLanguage(), {config}=useDataVersion()
  const copy=words[lang]
  const [params,setParams]=useSearchParams()
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{const timer=window.setInterval(()=>setNow(new Date()),60000);return()=>window.clearInterval(timer)},[])
  const rawMajor=params.get(SELECT_MAJOR)??'statistics',rawYear=params.get(SELECT_YEAR)??'2'
  const major=MAJORS.includes(rawMajor)?rawMajor:'',year=YEARS.includes(rawYear)?rawYear:''
  const occupations=useMemo(()=>homeOccupations(major),[major])
  const rawNoc=params.get(SELECT_NOC)??'21211'
  const noc=occupations.some(o=>o.noc_2021===rawNoc)?rawNoc:''
  const previewNoc=noc||occupations[0]?.noc_2021||''
  const selection={major,year,noc}
  const market=useMemo(()=>homeMarket(previewNoc),[previewNoc])
  const actions=useMemo(()=>homeActions(marketSource.bundle,major,year,noc,demo,now,{
    courses:courseSource.bundle,pathways:pathwaySource.bundle,opportunities:opportunitySource.bundle,opportunityReviews:config.opportunityReviews,
  }),[marketSource.bundle,courseSource.bundle,pathwaySource.bundle,opportunitySource.bundle,config.opportunityReviews,major,year,noc,demo,now])
  function update(key:string,value:string) {
    const next=new URLSearchParams(params)
    next.set(key,value)
    if(key===SELECT_MAJOR&&!homeOccupations(value).some(o=>o.noc_2021===noc))next.set(SELECT_NOC,'')
    setParams(next,{replace:true})
  }
  const actionKey=major+'|'+year+'|'+noc
  const courseLink=actions.programId?'/course-map?'+new URLSearchParams({program:actions.programId}):'/course-map'
  const skillWithResource=actions.skills.find(s=>s.resourceCount>0)
  const skillLink=actions.resourceCount!==null&&skillWithResource?'/resources?'+new URLSearchParams({skill:skillWithResource.id}):'/resources'
  const event=actions.opportunity
  const eventDate=event?.start_precision==='date'?event.start_date:event?.start_at?localDay(new Date(event.start_at),event.timezone??'America/Toronto'):null
  const loadingSkills=pathwaySource.phase==='loading'||courseSource.phase==='loading'||(!actions.skills.length&&marketSource.phase==='loading')
  const unavailable=(source:BundleSource)=>source.phase!=='ok'||source.bundle?.manifest.run_status==='failed'
  const relevant=[marketSource,courseSource,pathwaySource,opportunitySource]
  const partial=relevant.some(s=>s.bundle?.manifest.run_status==='partial')
  const stale=relevant.some(s=>s.stale)
  const liveSummary=[copy.courses+': '+(actions.courses.length||copy.missing),copy.skills+': '+(actions.skills.length||copy.missing),copy.opportunity+': '+(event?.title??copy.missing)].join(' · ')
  return <div className="desktop-home">
    <section className="dh-hero dh-section" aria-labelledby="dh-hero-heading">
      <div className="dh-hero-inner">
        <p className="dh-kicker">{copy.explore}</p>
        <h1 id="dh-hero-heading">
          <span>{copy.study} <GoldSelect label={copy.chooseMajor} value={major} onChange={v=>update(SELECT_MAJOR,v)} options={[...MAJORS.map((id,i)=>({value:id,label:copy.majors[i]})),{value:'',label:copy.unknownMajor}]}/></span>
          {' '}<span>{copy.now} <GoldSelect label={copy.chooseYear} value={year} onChange={v=>update(SELECT_YEAR,v)} options={[...YEARS.map((id,i)=>({value:id,label:copy.years[i]})),{value:'',label:copy.unknownYear}]}/></span>
          <span className="dh-intent">{copy.want} <GoldSelect label={copy.chooseRole} value={noc} onChange={v=>update(SELECT_NOC,v)} options={[{value:'',label:copy.unknownRole},...occupations.map(o=>({value:o.noc_2021,label:lang==='zh'?o.name_zh:o.name_en}))]}/></span>
        </h1>
        <p className="dh-intro">{copy.intro}</p>
        <section className="dh-next" aria-label={copy.next}>
          <svg viewBox="0 0 1200 105" preserveAspectRatio="none" aria-hidden="true" className="dh-trajectory"><path d="M0 95 C390 84 810 40 1200 8" stroke="#acc5f8" strokeWidth="2.5" fill="none" strokeDasharray="5 7"/><g fill="#114399" stroke="#f8d56d" strokeWidth="3"><circle cx="170" cy="89" r="6"/><circle cx="600" cy="58" r="6"/><circle cx="1020" cy="24" r="6"/></g></svg>
          <div className="dh-action-grid">
            <article className="dh-action">
              <h2>{copy.courses}</h2><div key={'courses'+actionKey} className="dh-result">
                {actions.courses.length?<><ul className="dh-course-list">{actions.courses.map(c=><li key={c.id}><a href={c.officialUrl} target="_blank" rel="noreferrer" title={c.title}>{c.id}</a></li>)}</ul><p>{copy.courseNote}</p></>:<p>{copy.courseEmpty}</p>}
              </div><Link className="dh-action-link" to={courseLink}>{copy.openCourses}<span aria-hidden="true">→</span></Link>
            </article>
            <article className="dh-action">
              <h2>{copy.skills}</h2><div key={'skills'+actionKey} className="dh-result">
                {loadingSkills?<p role="status">{t('market.loading')}</p>:actions.skills.length?<><ul className="dh-skill-list">{actions.skills.map(s=><li key={s.id}>
                  <span>{s.label}</span><small>{actions.skillBasis==='site-sample'&&s.d>0?s.n+'/'+s.d:actions.resourceCount!==null?s.resourceCount+' '+copy.resourcesAvailable:copy.missing}</small>
                  {actions.skillBasis==='site-sample'&&s.rate!==null&&<span className="dh-skill-bar"><i style={{width:Math.min(100,Math.max(0,s.rate*100))+'%'}}/></span>}
                </li>)}</ul>
                  <p>{actions.skillBasis==='course-candidates'?copy.skillCourse:copy.skillSample}</p>
                  {actions.skillBasis==='site-sample'&&actions.skillSampleD!==null&&<p>{copy.sampleBasis}: {actions.skillSampleD}{actions.skillSampleD<20?' · '+copy.sampleCaution:''}</p>}
                </>:<p>{[marketSource,courseSource,pathwaySource].some(unavailable)?copy.dataUnavailable:copy.skillNone}</p>}
              </div><Link className="dh-action-link" to={skillLink}>{copy.openSkills}<span aria-hidden="true">→</span></Link>
            </article>
            <article className="dh-action">
              <h2>{copy.opportunity}</h2><div key={'opportunity'+actionKey} className="dh-result">
                {opportunitySource.phase==='loading'?<p role="status">{t('market.loading')}</p>:event?<><p className="dh-event-date">{eventDate?displayDate(eventDate,lang):copy.noDate}</p><h3>{event.title}</h3><p>{copy.opportunityNote}</p></>:<p>{unavailable(opportunitySource)?copy.dataUnavailable:copy.opportunityEmpty}</p>}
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
    <MarketPreview market={market} occupations={occupations} selection={selection} selectedNoc={previewNoc} setNoc={v=>update(SELECT_NOC,v)} copy={copy}/>
    <section className="dh-desk dh-section" aria-labelledby="dh-desk-heading">
      <header><h2 id="dh-desk-heading">{copy.desk}</h2><p>{copy.deskIntro}</p></header>
      <div className="dh-desk-grid">
        {([
          ['courses','/planner',copy.deskCourses,copy.deskCoursesNote],
          ['market','/market',copy.deskMarket,copy.deskMarketNote],
          ['resources','/resources',copy.deskResources,copy.deskResourcesNote],
          ['opportunity','/opportunities',copy.deskOpportunity,copy.deskOpportunityNote],
        ] as const).map(([kind,to,title,description])=><Link key={kind} to={to} className="dh-desk-card">
          <div className="dh-object"><DeskArt kind={kind}/></div><div className="dh-desk-copy"><h3>{title}</h3><p>{description}</p><span>{copy.enter}<span aria-hidden="true"> →</span></span></div>
        </Link>)}
      </div>
      <p className="dh-desk-note">{copy.sourceNote}</p>
    </section>
  </div>
}
export function DesktopHome({market,demo}:{market:BundleSource;demo:boolean}) {
  const {config}=useDataVersion()
  const initial=new Map([[config.marketBundlePath,market]])
  const opportunityPath=config.opportunitiesBundlePath??config.pathwaysBundlePath
  return <Source url={config.courseBundlePath} known={initial}>{course=>
    <Source url={config.pathwaysBundlePath} known={new Map([...initial,[config.courseBundlePath,course]])}>{pathway=>
      <Source url={opportunityPath} known={new Map([...initial,[config.courseBundlePath,course],[config.pathwaysBundlePath,pathway]])}>{opportunity=>
        <DesktopContent marketSource={market} courseSource={course} pathwaySource={pathway} opportunitySource={opportunity} demo={demo}/>
      }</Source>
    }</Source>
  }</Source>
}
