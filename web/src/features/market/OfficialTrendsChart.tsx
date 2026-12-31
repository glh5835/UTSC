import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import { displayDate } from '../../i18n/displayDate'
import {
  occupations as allOccupations,
  defaultLines,
  getComparisonTrends,
  getMarketData,
  getRecentAverage,
  getTorontoData,
  getTrendHighlights,
  getTrendSummary,
  hasVacancyData,
  maxLines,
  rankOccupations,
  retrievedOn,
  sources,
  toggleLine,
  trendDisplayFrom,
  type Major,
  type Region,
} from './officialTrends'
import { OfficialMarket } from './OfficialMarket'
import { OutlookBars, OutlookGuide, outlookLevel } from './OutlookGuide'
import './officialTrends.css'

type Metric = 'vacancies' | 'relativeGrowth'
type Occupation = (typeof allOccupations)[number]

const frenchNames: Record<string, string> = {
  '21232': 'Développeurs et programmeurs de logiciels',
  '21231': 'Ingénieurs et concepteurs en logiciel',
  '21222': 'Spécialistes des systèmes informatiques',
  '22221': 'Techniciens du soutien aux utilisateurs',
  '11101': 'Analystes financiers et en placements',
  '21211': 'Scientifiques des données',
  '21221': 'Spécialistes des systèmes commerciaux',
  '21223': 'Analystes de bases de données',
  '21220': 'Spécialistes de la cybersécurité',
  '21234': 'Développeurs et programmeurs Web',
  '21230': 'Développeurs de systèmes informatiques',
  '21210': 'Mathématiciens, statisticiens et actuaires',
  '41220': 'Enseignants au secondaire',
}

/** Names short enough to stand at the end of a line. The table has the full ones. */
const lineNames: Record<string, [en: string, fr: string]> = {
  '21232': ['Software developers', 'Dév. de logiciels'],
  '21231': ['Software engineers', 'Ingénieurs logiciel'],
  '21222': ['Information systems', 'Systèmes informat.'],
  '22221': ['User support', 'Soutien technique'],
  '11101': ['Financial analysts', 'Analystes financiers'],
  '21211': ['Data scientists', 'Science des données'],
  '21221': ['Business systems', 'Systèmes commerc.'],
  '21223': ['Database analysts', 'Bases de données'],
  '21220': ['Cybersecurity', 'Cybersécurité'],
  '21234': ['Web developers', 'Développeurs Web'],
  '21230': ['Systems developers', 'Dév. de systèmes'],
  '21210': ['Math and statistics', 'Math et statistique'],
  '41220': ['Secondary teachers', 'Enseignants'],
}

function axisBounds(values: number[], metric: Metric) {
  const low = Math.min(0, ...values)
  const high = Math.max(metric === 'vacancies' ? 1 : 0, ...values)
  const raw = (high - low || 1) / 4
  const unit = 10 ** Math.floor(Math.log10(raw))
  const nice = ([1, 2, 5, 10].find(n => n * unit >= raw) ?? 10) * unit
  const step = metric === 'vacancies' ? Math.max(1, nice) : nice
  const min = Math.floor(low / step) * step
  const max = Math.max(min + step, Math.ceil(high / step) * step)
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step)
  return { min, max, ticks }
}

const color = (slot: number) => `var(--ot-line-${slot})`

export function OfficialTrends() {
  const { lang } = useLanguage()
  const label = (zh: string, en: string, fr: string) => ({ zh, en, fr })[lang]

  const [major, setMajor] = useState<Major>('statistics')
  const [region, setRegion] = useState<Region>('Canada')
  const [lines, setLines] = useState(() => defaultLines('statistics', 'Canada'))
  const [metric, setMetric] = useState<Metric>('vacancies')
  const [quarter, setQuarter] = useState<string | null>(null)
  // The mouse brings out one line for as long as it stays; a press keeps it out.
  const [hovered, setHovered] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)

  const plot = useRef<HTMLDivElement>(null)
  const [plotSize, setPlotSize] = useState(640)
  useEffect(() => {
    const element = plot.current
    if (!element) return
    const measure = () => {
      const width = Math.floor(element.getBoundingClientRect().width)
      if (width > 0) setPlotSize(width)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  const programs: { id: Major; name: string }[] = [
    { id: 'all', name: label('全部专业', 'All programs', 'Tous les programmes') },
    { id: 'statistics', name: label('统计学', 'Statistics', 'Statistique') },
    { id: 'mathematics', name: label('数学', 'Mathematics', 'Mathématiques') },
    { id: 'computer_science', name: label('计算机科学', 'Computer science', 'Informatique') },
  ]
  const programLabel = label('专业', 'Program', 'Programme')
  const regionLabel = label('空缺地区', 'Vacancy region', 'Région des postes')
  const regionName = region === 'Canada'
    ? label('加拿大全国', 'Canada', 'Canada') : label('安大略省', 'Ontario', 'Ontario')
  const missing = label('暂无数据', 'No data', 'Aucune donnée')

  const name = (o?: Occupation) => !o ? '—' : lang === 'zh' ? o.name_zh
    : lang === 'fr' ? frenchNames[o.noc_2021] ?? o.name_en : o.name_en
  const lineName = (o?: Occupation) => !o ? '—' : lang === 'zh' ? o.name_zh
    : lineNames[o.noc_2021]?.[lang === 'fr' ? 1 : 0] ?? name(o)
  const number = (n: number, digits = 0) => n.toLocaleString(lang, { maximumFractionDigits: digits })
  const percent = (n: number) => {
    const text = Math.abs(n).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    const zero = Math.abs(n) < 0.05
    return (zero ? '' : n > 0 ? '+' : '−') + text + (lang === 'fr' ? ' %' : '%')
  }
  const money = (n: number) => n.toLocaleString(lang, { style: 'currency', currency: 'CAD', currencyDisplay: 'narrowSymbol' })

  const ranked = rankOccupations(major, region)
  const codes = ranked.map(o => o.noc_2021)
  const comparison = getComparisonTrends(codes, region)
  const { quarters } = comparison
  const shown = comparison.series.filter(s => s.noc in lines)
  const count = Object.keys(lines).length
  const full = count >= maxLines
  const picked = hovered ?? pinned
  const highlighted = picked !== null && picked in lines ? picked : null

  const latestQuarter = quarters.at(-1) ?? null
  const active = quarter !== null && quarters.includes(quarter) ? quarter : latestQuarter
  const activeIndex = quarters.indexOf(active ?? '')

  // Vacancies are ranked within one period only.
  const samePeriod = comparison.series.filter(s => s.summary.latestQuarter === latestQuarter).map(s => s.noc)
  const { mostVacancies, fastestGrowth } = getTrendHighlights(samePeriod, region)
  const { highestMedianWage } = getTrendHighlights(codes, region)

  function changeProgram(next: Major) {
    setMajor(next)
    setLines(defaultLines(next, region))
    setHovered(null)
    setPinned(null)
  }
  function toggle(noc: string) {
    setLines(toggleLine(lines, noc))
    setPinned(null)
  }
  const pin = (noc: string | null) => {
    setHovered(null)
    setPinned(noc === pinned ? null : noc)
  }

  // Chart geometry, in CSS pixels
  const values = shown.flatMap(s => s.points.flatMap(p => p[metric] ?? []))
  const axis = axisBounds(values, metric)
  const width = Math.max(240, plotSize)
  const named = width >= 460
  const height = named ? 360 : 290
  const left = 50
  const right = width - (named ? (lang === 'zh' ? 122 : lang === 'fr' ? 158 : 146) : 10)
  const top = 14
  const bottom = height - 30
  const spacing = (right - left) / Math.max(1, quarters.length - 1)
  const x = (i: number) => quarters.length === 1 ? (left + right) / 2 : left + i * spacing
  const y = (v: number) => bottom - (v - axis.min) / (axis.max - axis.min) * (bottom - top)
  const every = Math.max(1, Math.ceil(68 / spacing))
  // Without names on the right, the last quarter is written to the left of its point and takes more room.
  const labelled = (i: number) => {
    const back = quarters.length - 1 - i
    return back === 0 || (back % every === 0 && back * spacing >= (named ? 68 : 94))
  }

  const drawn = shown.flatMap(s => {
    const available = s.points.flatMap((p, i) => p[metric] === null ? [] : [i])
    if (!available.length) return []
    let path = ''
    s.points.forEach((p, i) => {
      const v = p[metric]
      if (v !== null) path += (i > 0 && s.points[i - 1][metric] !== null ? 'L' : 'M') + x(i) + ' ' + y(v)
    })
    return [{ ...s, path, color: color(lines[s.noc]), labelY: y(s.points[available.at(-1)!][metric]!) + 4 }]
  })
  // Names at the ends of the lines, moved apart where they would touch
  const ends = [...drawn].sort((a, b) => a.labelY - b.labelY)
  ends.forEach((line, i) => { if (i) line.labelY = Math.max(line.labelY, ends[i - 1].labelY + 17) })
  for (let i = ends.length - 1, limit = bottom + 4; i >= 0; i--) {
    ends[i].labelY = Math.min(ends[i].labelY, limit)
    limit = ends[i].labelY - 17
  }
  // The highlighted line goes last, on top of the others.
  const layered = [...drawn].sort((a, b) => Number(a.noc === highlighted) - Number(b.noc === highlighted))

  function nearestLine(event: MouseEvent<HTMLElement>, reach: number) {
    const box = event.currentTarget.getBoundingClientRect()
    const px = event.clientX - box.left
    const py = event.clientY - box.top
    let nearest: string | null = null
    let best = reach
    const measure = (noc: string, distance: number) => {
      if (distance < best) {
        best = distance
        nearest = noc
      }
    }
    for (const line of drawn) {
      if (named && px > right + 6) {
        measure(line.noc, Math.abs(py - (line.labelY - 4)))
        continue
      }
      line.points.forEach((point, i) => {
        const v = point[metric]
        if (v === null) return
        const ax = x(i), ay = y(v)
        const next = line.points[i + 1]?.[metric] ?? null
        const dx = next === null ? 0 : x(i + 1) - ax
        const dy = next === null ? 0 : y(next) - ay
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
        measure(line.noc, Math.hypot(px - ax - t * dx, py - ay - t * dy))
      })
    }
    return nearest
  }

  const undrawn = shown.filter(s => !drawn.some(line => line.noc === s.noc))
  const source = (id: string) => sources.find(s => s.source_id === id)!
  const period = (id: string) => source(id).reference_period.replace(' to ', '–')
  const metricFrom = label(`较 ${trendDisplayFrom}`, `Since ${trendDisplayFrom}`, `Depuis ${trendDisplayFrom}`)
  const columns = {
    average: label('平均空缺', 'Vacancies', 'Postes vacants'),
    change: label('变化', 'Change', 'Variation'),
    entry: label('入门时薪', 'Entry-level pay', 'Salaire débutant'),
    median: label('多伦多工资中位数', 'Toronto median pay', 'Salaire médian à Toronto'),
    outlook: label('多伦多前景', 'Toronto outlook', 'Perspectives à Toronto'),
  }

  return <section className="official-trends" aria-label={label('官方就业趋势', 'Official employment trends', 'Tendances officielles de l’emploi')}>
    <div className="ot-tools">
      <div className="ot-segments ot-programs" role="group" aria-label={programLabel}>
        {programs.map(p => <button key={p.id} type="button" aria-pressed={major === p.id} onClick={() => changeProgram(p.id)}>{p.name}</button>)}
      </div>
      <label className="ot-field ot-program-select">{programLabel}
        <select value={major} onChange={e => changeProgram(e.target.value as Major)}>
          {programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <label className="ot-field">{regionLabel}
        <select value={region} onChange={e => setRegion(e.target.value as Region)}>
          <option value="Canada">{label('加拿大全国', 'Canada', 'Canada')}</option>
          <option value="Ontario">{label('安大略省', 'Ontario', 'Ontario')}</option>
        </select>
      </label>
      <OfficialMarket asPanel />
    </div>

    <div className="ot-highlights" role="group" aria-label={label('数据亮点', 'Highlights', 'Faits saillants')}>
      {[
        { id: 'most', title: label('平均空缺最多 · 近四季', 'Most vacancies · last four quarters', 'Plus de postes vacants · quatre trimestres'), row: mostVacancies,
          value: mostVacancies && number(getRecentAverage(mostVacancies.noc, region)!) },
        { id: 'growth', title: label('空缺增长最快 · 比前四季', 'Fastest growth · vs. prior four quarters', 'Plus forte hausse · contre les quatre précédents'), row: fastestGrowth,
          value: fastestGrowth && percent(fastestGrowth.summary.changePercent!) },
        { id: 'pay', title: label('工资中位数最高 · 多伦多', 'Highest median pay · Toronto', 'Salaire médian le plus élevé · Toronto'), row: highestMedianWage,
          value: highestMedianWage && money(highestMedianWage.toronto!.hourly_wage_median!) + label('/小时', '/h', '/h') },
      ].map(card => <div className="ot-card" key={card.id}>
        <small>{card.title}</small>
        <strong>{card.value ?? missing}</strong>
        <span>{name(card.row?.occupation)}</span>
      </div>)}
    </div>

    <div className="ot-main">
      <div className="ot-card ot-chart">
        <div className="ot-heading">
          <div>
            <h2>{label('季度趋势', 'Quarterly trend', 'Tendance trimestrielle')}</h2>
            <p className="ot-small">{regionName} · {metric === 'vacancies' ? label('职位空缺数', 'job vacancies', 'postes vacants')
              : label(`空缺比 ${trendDisplayFrom} 多或少百分之几`, `change in vacancies since ${trendDisplayFrom}`, `variation des postes vacants depuis ${trendDisplayFrom}`)}</p>
          </div>
          <div className="ot-segments" role="group" aria-label={label('统计指标', 'Metric', 'Indicateur')}>
            <button type="button" aria-pressed={metric === 'vacancies'} onClick={() => setMetric('vacancies')}>{label('空缺数', 'Vacancies', 'Postes')}</button>
            <button type="button" aria-pressed={metric === 'relativeGrowth'} onClick={() => setMetric('relativeGrowth')}>{metricFrom}</button>
          </div>
        </div>

        <div className="ot-plot" ref={plot}
          onPointerMove={e => { if (e.pointerType === 'mouse') setHovered(nearestLine(e, 16)) }}
          onPointerLeave={e => { if (e.pointerType === 'mouse') setHovered(null) }}
          onClick={e => pin(nearestLine(e, 26))}>
          {drawn.length ? <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img"
            aria-label={label('季度趋势折线图：', 'Quarterly trend chart: ', 'Graphique des tendances : ') + drawn.map(s => name(s.occupation)).join(label('、', ', ', ', '))}>
            {axis.ticks.map(v => <g key={v}>
              <line className={v === 0 ? 'ot-grid ot-zero' : 'ot-grid'} x1={left} x2={right} y1={y(v)} y2={y(v)} />
              <text className="ot-axis" x={left - 8} y={y(v) + 4} textAnchor="end">{number(v).replace('-', '−')}{metric === 'relativeGrowth' && (lang === 'fr' ? ' %' : '%')}</text>
            </g>)}
            {quarters.map((q, i) => labelled(i) &&
              <text key={q} className="ot-axis" x={x(i)} y={height - 8}
                textAnchor={i === quarters.length - 1 && !named ? 'end' : 'middle'}>{q}</text>)}
            {activeIndex >= 0 && <line className="ot-cursor" x1={x(activeIndex)} x2={x(activeIndex)} y1={top} y2={bottom} />}
            {layered.map(line => <g key={line.noc}
              className={'ot-line' + (highlighted === null ? '' : line.noc === highlighted ? ' is-highlighted' : ' is-dimmed')}>
              <path d={line.path} fill="none" style={{ stroke: line.color }} />
              {line.points.map((p, i) => {
                const v = p[metric]
                if (v === null) return null
                // Every quarter would be too busy: mark the chosen one, weak data and points that no line reaches.
                const alone = (line.points[i - 1]?.[metric] ?? null) === null && (line.points[i + 1]?.[metric] ?? null) === null
                return i === activeIndex || p.lowQuality || alone
                  ? <circle key={p.quarter} cx={x(i)} cy={y(v)} r={i === activeIndex ? 5 : 3.5}
                    style={{ stroke: line.color, fill: p.lowQuality ? 'var(--panel)' : line.color }} /> : null
              })}
              {named && <text className="ot-line-name" x={right + 12} y={line.labelY}>{lineName(line.occupation)}</text>}
            </g>)}
            {quarters.map((q, i) => <rect key={q} x={x(i) - spacing / 2} y={0} width={spacing} height={bottom} fill="transparent"
              onMouseEnter={() => setQuarter(q)} onClick={() => setQuarter(q)} />)}
          </svg> : <p className="ot-empty" role="status">{count === 0
            ? label('在表里勾选职业，就会画在这里。', 'Tick an occupation in the table to draw it here.', 'Cochez une profession dans le tableau pour la tracer ici.')
            : label('选中的职业没有可以画的数据。', 'The selected occupations have no data to draw.', 'Aucune donnée à tracer pour cette sélection.')}</p>}
        </div>

        {shown.length > 0 && <div className="ot-readings">
          <select aria-label={label('查看季度', 'Quarter', 'Trimestre')} value={active ?? ''} onChange={e => setQuarter(e.target.value)}>
            {quarters.map(q => <option key={q}>{q}</option>)}
          </select>
          {shown.map(s => {
            const point = s.points[activeIndex]
            const value = point?.[metric] ?? null
            return <button key={s.noc} type="button" aria-pressed={pinned === s.noc}
              title={label('突出这条线', 'Highlight this line', 'Mettre cette ligne en évidence')}
              className={highlighted === s.noc ? 'is-highlighted' : undefined}
              onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(s.noc) }}
              onPointerLeave={() => setHovered(null)} onClick={() => pin(s.noc)}>
              <i style={{ background: color(lines[s.noc]) }} aria-hidden="true" />
              {lineName(s.occupation)} <strong>{value === null ? missing : metric === 'vacancies' ? number(value) : percent(value)}{point?.lowQuality && ' E'}</strong>
            </button>
          })}
        </div>}

        {drawn.some(s => s.points.some(p => p.lowQuality)) && <p className="ot-small">{label(
          '空心点（E）：官方提醒这个数字不太可靠，谨慎参考。', 'Hollow points (E): Statistics Canada advises using these figures with caution.', 'Points vides (E) : Statistique Canada recommande la prudence.')}</p>}
        {drawn.some(s => s.points.some(p => p.vacancies === null)) && <p className="ot-small">{label(
          '线断开的季度，数据不够可靠，官方没有公布。', 'A gap in a line is a quarter whose figure was too unreliable to publish.', 'Une interruption indique un trimestre non publié, faute de fiabilité.')}</p>}
        {drawn.length > 0 && undrawn.length > 0 && <p className="ot-small">{label('没有画出：', 'Not drawn: ', 'Non tracées : ')}{undrawn.map(s => name(s.occupation)).join(label('、', ', ', ', '))}{label(
          `。${trendDisplayFrom} 没有数据，没法比较。`, `. There is no ${trendDisplayFrom} figure to compare with.`, `. Aucune donnée pour ${trendDisplayFrom}.`)}</p>}
      </div>

      <div className="ot-card ot-compare">
        <div>
          <h2 id="ot-compare-title">{label('各职业对比', 'Compare occupations', 'Comparer les professions')}</h2>
          <p className="ot-small">{label(
            `空缺是近四季平均，变化是和前四季比。空缺和入门时薪：${regionName}。勾选后画在图上，最多 ${maxLines} 个。`,
            `Vacancies are a four-quarter average, compared with the prior four. Vacancies and entry-level pay: ${regionName}. Tick to draw, up to ${maxLines}.`,
            `Moyenne des postes vacants sur quatre trimestres, contre les quatre précédents. Postes et salaire débutant : ${regionName}. Cochez pour tracer, ${maxLines} au maximum.`)}{' '}
            <strong role="status">{full ? label(`已选满 ${maxLines} 个，先取消一个才能换。`, `${maxLines} selected. Untick one to swap.`, `${maxLines} sélectionnées. Décochez-en une pour changer.`)
              : label(`已选 ${count} 个。`, `${count} selected.`, `${count} sélectionnée${count > 1 ? 's' : ''}.`)}</strong></p>
        </div>
        {/* The roles keep this a table where the narrow layout stacks its cells. */}
        <table role="table" aria-labelledby="ot-compare-title">
          <thead role="rowgroup"><tr role="row">
            <th role="columnheader" scope="col">{label('职业', 'Occupation', 'Profession')}</th>
            {Object.entries(columns).map(([id, title]) => <th role="columnheader" scope="col" key={id}>{title}</th>)}
          </tr></thead>
          <tbody role="rowgroup">
            {ranked.map(o => {
              const noc = o.noc_2021
              const on = noc in lines
              const drawable = hasVacancyData(noc, region)
              const average = getRecentAverage(noc, region)
              const summary = getTrendSummary(noc, region)
              const change = summary.changePercent
              const entry = getMarketData(noc, region)?.entry_level_offered_hourly_wage ?? null
              const toronto = getTorontoData(noc)
              const level = outlookLevel(toronto?.outlook_rating)
              return <tr role="row" key={noc} className={highlighted === noc ? 'is-highlighted' : undefined}
                onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(on ? noc : null) }}
                onPointerLeave={() => setHovered(null)}
                onClick={e => { if (on && !(e.target as Element).closest('label')) pin(noc) }}>
                <th role="rowheader" scope="row"><label>
                  <input type="checkbox" checked={on} disabled={!on && (full || !drawable)} onChange={() => toggle(noc)}
                    style={on ? { accentColor: color(lines[noc]) } : undefined} />
                  <span>{name(o)}{!drawable && <small>{label('没有空缺数据，不能画图', 'No vacancy data to draw', 'Aucune donnée à tracer')}</small>}</span>
                </label></th>
                <td role="cell" data-label={columns.average}>{average === null ? <span className="ot-none">{missing}</span> : number(average)}</td>
                <td role="cell" data-label={columns.change}>{change === null ? <span className="ot-none">{missing}</span>
                  : <strong className={change >= 0.05 ? 'ot-up' : change <= -0.05 ? 'ot-down' : undefined}>{percent(change)}</strong>}
                  {summary.comparable && summary.lowQuality && <small>{label('含 E 级数据', 'Includes E data', 'Données E')}</small>}</td>
                <td role="cell" data-label={columns.entry}>{entry === null ? <span className="ot-none">{missing}</span> : money(entry)}</td>
                <td role="cell" data-label={columns.median}>{toronto?.hourly_wage_median == null ? <span className="ot-none">{missing}</span> : money(toronto.hourly_wage_median)}</td>
                <td role="cell" data-label={columns.outlook}>{level ? <span className="ot-outlook"><OutlookBars rating={level.rating} />{level.name[lang]}</span>
                  : <span className="ot-none">{missing}</span>}</td>
              </tr>
            })}
          </tbody>
        </table>
      </div>
    </div>

    <OutlookGuide />

    <p className="ot-small">
      {label('空缺和入门时薪：', 'Vacancies and entry-level pay: ', 'Postes vacants et salaire débutant : ')}
      <a href={source('statcan_job_vacancies').url}>Statistics Canada · 14-10-0443-01</a>{latestQuarter && label(`，截至 ${latestQuarter}`, `, through ${latestQuarter}`, `, jusqu’à ${latestQuarter}`)}
      {label('；多伦多工资：', '; Toronto pay: ', ' ; salaires à Toronto : ')}
      <a href={source('job_bank_wages').url}>Job Bank</a> {period('job_bank_wages')}
      {label('；多伦多前景：', '; Toronto outlook: ', ' ; perspectives à Toronto : ')}
      <a href={source('job_bank_outlook').url}>Job Bank</a> {period('job_bank_outlook')}
      {label('。获取日期：', '. Retrieved ', '. Consulté le ')}{displayDate(retrievedOn, lang)}{label('。', '.', '.')}{' '}
      {label('统计面向全部劳动力市场，不只是学生；空缺和前景都不代表求职成功率。',
        'Figures cover the whole labour market, not just students. Neither vacancies nor the outlook measure your chance of being hired.',
        'Les données couvrent tout le marché du travail, pas seulement les étudiants. Ni les postes vacants ni les perspectives ne mesurent la probabilité d’embauche.')}
    </p>
  </section>
}
