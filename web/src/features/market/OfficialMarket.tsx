import { displayDate } from '../../i18n/displayDate'
import { useId, useState } from 'react'
import { useResultMotion } from '../../components/useResultMotion'
import { Surface } from '../../components/Surface'
import data from '../../data/official_market.json'
import { useLanguage } from '../../i18n/LanguageContext'
import './officialMarket.css'

const majors: Record<string, string[]> = {
  mathematics: ['数学', 'Mathematics', 'Mathématiques'],
  statistics: ['统计学', 'Statistics', 'Statistique'],
  computer_science: ['计算机科学', 'Computer science', 'Informatique'],
}

export function OfficialMarket({ trends = false, asPanel = false }: { trends?: boolean; asPanel?: boolean }) {
  const { lang } = useLanguage()
  const [noc, setNoc] = useState(data.occupations[0].noc_2021)
  const [region, setRegion] = useState('Canada')
  const [open, setOpen] = useState(false)
  const content = <OfficialView {...{ trends, noc, region, setNoc, setRegion, asPanel }} />
  if (!asPanel) return content
  const title = { zh: '官方就业数据', en: 'Official labour data', fr: 'Données officielles' }[lang]
  return <>
    <button type="button" className="market-official" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M2 9 12 3 22 9H2ZM5 11v7m5-7v7m4-7v7m5-7v7M2 21h20" />
      </svg>{title}
    </button>
    {open && <Surface title={title} className="market-official-panel" onDismiss={() => setOpen(false)}>{content}</Surface>}
  </>
}

export function OfficialView({ trends, noc, region, setNoc, setRegion, asPanel }: {
  trends: boolean
  asPanel?: boolean
  noc: string
  region: string
  setNoc: (value: string) => void
  setRegion: (value: string) => void
}) {
  const { lang } = useLanguage()
  const index = { zh: 0, en: 1, fr: 2 }[lang]
  const label = (zh: string, en: string, fr: string) => [zh, en, fr][index]
  const occupation = data.occupations.find(o => o.noc_2021 === noc)!
  const row = data.vacancies.find(v => v.noc_2021 === noc && v.region === region)
  const quarterResults = useResultMotion<HTMLUListElement>(row)
  const scopeId = useId()
  const seriesId = useId()
  const city = data.toronto.find(t => t.noc_2021 === noc)
  const quarters = row?.quarters.filter(q => q.quarter >= data.trend_display_from) ?? []
  const peak = Math.max(1, ...quarters.flatMap(q => q.vacancies == null ? [] : [q.vacancies]))
  const missing = label('暂无数据', 'No data', 'Données indisponibles')
  const caution = label('数据不够可靠，谨慎参考', 'Low reliability. Use with caution.', 'Fiabilité faible. À interpréter avec prudence.')
  const amount = (n?: number | null, digits = 0) => n == null ? missing :
    n.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const fields = (ids: string[]) => ids.map(id => majors[id][index]).join(lang === 'zh' ? '、' : ', ') || label('无', 'None', 'Aucune')
  const note = lang === 'zh' ? occupation.major_note_zh : occupation.major_note_en
  const outlook = [
    label('非常有限', 'Very limited', 'Très limitées'), label('有限', 'Limited', 'Limitées'),
    label('一般', 'Moderate', 'Modérées'), label('良好', 'Good', 'Bonnes'), label('非常良好', 'Very good', 'Très bonnes'),
  ]
  const period = (id: string) => data.sources.find(s => s.source_id === id)!.reference_period.replace(' to ', '–')
  function source(id: string, title: string) {
    const s = data.sources.find(item => item.source_id === id)!
    const date = s.released_on ? displayDate(s.released_on, lang) :
      label('采集于 ', 'Retrieved ', 'Consulté le ') + displayDate(data.retrieved_on, lang)
    return <small><a href={s.url} title={date} aria-label={title + ' · ' + date}>{title}</a></small>
  }
  const statCan = source('statcan_job_vacancies', 'Statistics Canada · 14-10-0443-01')
  return <>
    <section className="panel official-market" aria-describedby={scopeId}>
      {!asPanel && <h2>{trends ? label('官方统计 · 季度职位空缺', 'Official statistics · Quarterly vacancies', 'Statistiques officielles · Postes vacants par trimestre')
        : label('官方就业数据', 'Official labour market data', 'Données officielles sur le marché du travail')}</h2>}
      {asPanel ? <p className="note" id={scopeId} hidden>{label('官方职业按 NOC 2021 分类，与网站招聘样本分别筛选。',
        'NOC 2021 occupations are independent of the job posting sample and its filters.',
        'Les professions de la CNP 2021 et les offres recueillies ont des filtres distincts.')}</p> : <p className="note" id={scopeId} hidden>{label('官方职业按 NOC 2021 分类，与下方网站招聘样本的岗位方向分别筛选。',
        'NOC 2021 occupations are independent of the job posting sample and its filters below.',
        'Les professions de la CNP 2021 et les offres recueillies ci-dessous ont des filtres distincts.')}</p>}
      <div className="official-controls">
        <label>{label('官方职业', 'Occupation', 'Profession')}
          <select value={noc} onChange={e => setNoc(e.target.value)}>
            {data.occupations.map(o => <option key={o.noc_2021} value={o.noc_2021}>
              {lang === 'zh' ? o.name_zh : o.name_en} · {o.noc_2021}
            </option>)}
          </select>
        </label>
        <label>{label('空缺统计地区', 'Vacancy region', 'Région des postes vacants')}
          <select value={region} onChange={e => setRegion(e.target.value)}>
            <option value="Canada">{label('加拿大全国', 'Canada', 'Canada')}</option>
            <option value="Ontario">{label('安大略省', 'Ontario', 'Ontario')}</option>
          </select>
        </label>
      </div>
      {trends ? <>
        <p className="note" id={seriesId} hidden>{label('职业分类调整影响了早期数据，趋势从', 'Due to reclassification, the series starts in', 'En raison du reclassement, la série commence en')} {data.trend_display_from}</p>
        {quarters.length ? <ul ref={quarterResults} className="monthly-bars" aria-describedby={seriesId}>
          {quarters.map(q => <li key={q.quarter}>
            <span>{q.quarter}</span>
            <span className="bar-track">{q.vacancies != null &&
              <span className="bar-fill" style={{ width: (100 * q.vacancies / peak) + '%' }} />}</span>
            <strong>{amount(q.vacancies)}{q.quality === 'E' && ' E'}</strong>
          </li>)}
        </ul> : <p role="status">{missing}</p>}
        {quarters.some(q => q.quality === 'E') && <p>E · {caution}</p>}
        {statCan}
      </> : <>
        <h3>{label('职位空缺与招聘时薪', 'Vacancies and offered wages', 'Postes vacants et salaires offerts')} · CAD/h</h3>
        {row ? <dl>
          <div><dt>{label('近四季平均空缺', 'Average vacancies, last four quarters', 'Moyenne sur quatre trimestres')}</dt><dd>{amount(row.vacancies_last_4_quarters)}</dd></div>
          <div><dt>{label('此前四季平均空缺', 'Previous four quarters', 'Quatre trimestres précédents')}</dt><dd>{amount(row.vacancies_previous_4_quarters)}</dd></div>
          <div><dt>{label('变化率', 'Change', 'Variation')}</dt><dd>{row.change_percent == null ? missing : amount(row.change_percent, 1) + '%'}</dd></div>
          <div><dt>{label('平均招聘时薪', 'Average offer', 'Salaire moyen offert')}</dt><dd>{amount(row.average_offered_hourly_wage, 2)}{row.average_offered_hourly_wage_quality === 'E' && <small> E · {caution}</small>}</dd></div>
          <div><dt>{label('入门招聘时薪', 'Entry-level offer', 'Salaire débutant offert')}</dt><dd>{amount(row.entry_level_offered_hourly_wage, 2)}</dd></div>
        </dl> : <p>{missing}</p>}
        {statCan} {row && <small> · {label('截至', 'Through', 'Jusqu’à')} {quarters.at(-1)?.quarter}</small>}
        <h3>{label('多伦多在职时薪', 'Toronto workers’ wages', 'Salaires à Toronto')} · CAD/h</h3>
        <dl>
          <div><dt>{label('低位', 'Low', 'Bas')}</dt><dd>{amount(city?.hourly_wage_low, 2)}</dd></div>
          <div><dt>{label('中位', 'Median', 'Médian')}</dt><dd>{amount(city?.hourly_wage_median, 2)}</dd></div>
          <div><dt>{label('高位', 'High', 'Haut')}</dt><dd>{amount(city?.hourly_wage_high, 2)}</dd></div>
        </dl>
        {source('job_bank_wages', 'Job Bank · ' + period('job_bank_wages'))}
        <h3>{label('多伦多就业前景', 'Toronto outlook', 'Perspectives à Toronto')} · {period('job_bank_outlook')}</h3>
        <p><strong>{city?.outlook_rating ? outlook[city.outlook_rating - 1] + ' (' + city.outlook_rating + '/5)' : missing}</strong> · {label('相对评级，不代表求职成功率。', 'Relative rating, not a hiring probability.', 'Évaluation relative, sans estimation de la probabilité d’embauche.')}</p>
        {source('job_bank_outlook', 'Job Bank')}
        <h3>{label('专业背景', 'Fields of study', 'Domaines d’études')}</h3>
        <p>{label('职业分类列出的专业', 'Fields named by NOC', 'Domaines cités par la CNP')} · {fields(occupation.direct_majors)}</p>
        {occupation.related_majors.length > 0 && <p>{label('相关专业', 'Related fields', 'Domaines connexes')} · {fields(occupation.related_majors)}</p>}
        {note && <p className="note" hidden>{note}</p>}
        {source('noc_2021', 'NOC 2021')} · {source('statcan_graduate_jobs', 'Statistics Canada · 2021')}
      </>}
    </section>
    {!asPanel && <h2>{label('网站采集的招聘样本', 'Job postings collected by this site', 'Offres recueillies par le site')}</h2>}
  </>
}
