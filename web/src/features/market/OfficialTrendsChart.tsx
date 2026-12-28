import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  occupations as allOccupations,
  getOccupations,
  getComparisonTrends,
  getTrendHighlights,
  sources,
  retrievedOn,
  trendDisplayFrom,
  type Major,
  type Region,
} from './officialTrends'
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

const colors = [
  '#2563eb', '#087f70', '#a14bad',
  '#b45309', '#b42350', '#5165a8',
  '#526c19', '#087c9e', '#925a43',
  '#475569', '#a23916', '#7849a8',
  '#356a45',
]

const dashes = [
  '', '7 4', '2 4', '10 4 2 4',
  '4 3', '12 5', '3 5', '9 3 2 3',
  '6 3 2 3', '14 4', '5 5',
  '2 2 6 2', '10 6 3 6',
]

function appearance(noc: string) {
  const index = Math.max(
    0,
    allOccupations.findIndex(o => o.noc_2021 === noc)
  )

  return {
    color: colors[index % colors.length],
    dash: dashes[index % dashes.length],
  }
}

function axisBounds(values: number[], metric: Metric) {
  const low = Math.min(0, ...values)
  const high = Math.max(
    metric === 'vacancies' ? 1 : 0,
    ...values
  )

  const raw = (high - low || 1) / 4
  const unit = 10 ** Math.floor(Math.log10(raw))

  const step =
    ([1, 2, 5, 10].find(n => n * unit >= raw) ?? 10) * unit

  const safeStep =
    metric === 'vacancies' ? Math.max(1, step) : step

  const min = Math.floor(low / safeStep) * safeStep

  const max = Math.max(
    min + safeStep,
    Math.ceil(high / safeStep) * safeStep
  )

  const ticks = Array.from(
    {
      length: Math.round((max - min) / safeStep) + 1,
    },
    (_, i) => min + i * safeStep
  )

  return { min, max, ticks }
}

export function OfficialTrends() {
  const { lang } = useLanguage()

  const label = (zh: string, en: string, fr: string) =>
    ({ zh, en, fr })[lang]

  const [major, setMajor] =
    useState<Major>('statistics')

  const [selection, setSelection] =
    useState<string[] | null>(null)

  const [region, setRegion] =
    useState<Region>('Canada')

  const [metric, setMetric] =
    useState<Metric>('vacancies')

  const [hidden, setHidden] =
    useState<string[]>([])

  const [activeQuarter, setActiveQuarter] =
    useState<string | null>(null)

  const [menuOpen, setMenuOpen] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)
  
  const [hoveredLine, setHoveredLine] = useState<string | null>(null)

  const [tooltip, setTooltip] = useState<{
    noc: string
    x: number
    y: number
  } | null>(null)

  const chartRef = useRef<HTMLDivElement>(null)

  const [chartWidth, setChartWidth] = useState(720)

  useEffect(() => {
    const element = chartRef.current

    if (!element) return

    const measure = () => {
      const width = Math.floor(
        element.getBoundingClientRect().width
      )

      if (width > 0) setChartWidth(width)
    }

    measure()

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null

    observer?.observe(element)

    window.addEventListener('resize', measure)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  const programs: { id: Major; name: string }[] = [
    {
      id: 'all',
      name: label(
        '全部专业',
        'All programs',
        'Tous les programmes'
      ),
    },
    {
      id: 'statistics',
      name: label(
        '统计学',
        'Statistics',
        'Statistique'
      ),
    },
    {
      id: 'mathematics',
      name: label(
        '数学',
        'Mathematics',
        'Mathématiques'
      ),
    },
    {
      id: 'computer_science',
      name: label(
        '计算机科学',
        'Computer science',
        'Informatique'
      ),
    },
  ]

  const available = getOccupations(major)

  const availableCodes = available.map(
    o => o.noc_2021
  )

  const selected =
    selection === null
      ? availableCodes
      : selection.filter(noc =>
          availableCodes.includes(noc)
        )

  const activeMetric =
    selected.length > 1 ? metric : 'vacancies'

  const comparison =
    getComparisonTrends(selected, region)

  const visible = comparison.series.filter(
    s => !hidden.includes(s.noc)
  )

  const latestQuarter =
    comparison.quarters.at(-1) ?? null

  const active =
    comparison.quarters.includes(activeQuarter ?? '')
      ? activeQuarter
      : latestQuarter

  const name = (o?: Occupation) =>
    !o
      ? label(
          '未知职业',
          'Unknown occupation',
          'Profession inconnue'
        )
      : lang === 'zh'
        ? o.name_zh
        : lang === 'fr'
          ? frenchNames[o.noc_2021] ?? o.name_en
          : o.name_en

  const number = (n: number, decimals = 1) =>
    n.toLocaleString(lang, {
      maximumFractionDigits: decimals,
    })

  const percent = (n: number) =>
    `${n > 0 ? '+' : ''}${number(n)}%`

  const missing = label(
    '暂无数据',
    'No data',
    'Données indisponibles'
  )

  const regionName =
    region === 'Canada'
      ? label('加拿大', 'Canada', 'Canada')
      : label('安大略省', 'Ontario', 'Ontario')

  const programName =
    programs.find(p => p.id === major)?.name ?? ''

  const statSource = sources.find(
    s => s.source_id === 'statcan_job_vacancies'
  )

  const wageSource = sources.find(
    s => s.source_id === 'job_bank_wages'
  )

  function updateSelection(next: string[] | null) {
    setSelection(next)
    setHidden([])
    setActiveQuarter(null)

    if (next !== null && next.length < 2) {
      setMetric('vacancies')
    }
  }

  function toggleOccupation(noc: string) {
    const next = selected.includes(noc)
      ? selected.filter(code => code !== noc)
      : [...selected, noc]

    updateSelection(
      next.length === availableCodes.length
        ? null
        : next
    )
  }

  function changeProgram(next: Major) {
    setMajor(next)
    updateSelection(null)
    setMetric('vacancies')
    setMenuOpen(false)
    setHoveredLine(null)
    setTooltip(null)
  }

  const samePeriod = comparison.series
    .filter(
      s => s.summary.latestQuarter === latestQuarter
    )
    .map(s => s.noc)

  const { mostVacancies, fastestGrowth } =
    getTrendHighlights(samePeriod, region)

  const { highestMedianWage } =
    getTrendHighlights(selected, region)

  const ranked = comparison.series.filter(
    s =>
      s.summary.comparable &&
      s.summary.latestQuarter === latestQuarter &&
      s.summary.changePercent !== null
  )

  const up = ranked.filter(
    s => s.summary.changePercent! > 0
  ).length

  const down = ranked.filter(
    s => s.summary.changePercent! < 0
  ).length

  const steady = ranked.length - up - down
  const excluded = selected.length - ranked.length

  const single =
    comparison.series.length === 1
      ? comparison.series[0]
      : null

  const singleChange =
    single?.summary.changePercent ?? null

  const conclusion =
    single &&
    single.summary.comparable &&
    singleChange !== null
      ? label(
          `${name(single.occupation)}：近四季度平均职位空缺较此前四季度${singleChange > 0 ? '增加' : singleChange < 0 ? '减少' : '变化'} ${number(Math.abs(singleChange))}%。`,
          `${name(single.occupation)}: average vacancies ${singleChange > 0 ? 'increased' : singleChange < 0 ? 'decreased' : 'changed'} by ${number(Math.abs(singleChange))}% versus the preceding four quarters.`,
          `${name(single.occupation)} : variation de ${percent(singleChange)} de la moyenne des postes vacants par rapport aux quatre trimestres précédents.`
        )
      : ranked.length > 0
        ? label(
            `近四季度与此前四季度相比：${up} 个职业增加，${down} 个减少，${steady} 个持平；${excluded} 个不可比较。`,
            `${up} occupations increased, ${down} decreased and ${steady} were unchanged versus the preceding four-quarter average; ${excluded} not comparable.`,
            `Moyenne des quatre derniers trimestres : ${up} en hausse, ${down} en baisse, ${steady} stables ; ${excluded} non comparables.`
          )
        : label(
            '目前没有可比较的四季度趋势数据。',
            'No comparable four-quarter trend data.',
            'Aucune tendance comparable sur quatre trimestres.'
          )

  const caution = label(
    '含 E 级数据，谨慎解读',
    'Includes E-rated data; use with caution',
    'Données de qualité E : prudence'
  )

  const values = visible.flatMap(s =>
    s.points.flatMap(p =>
      p[activeMetric] === null
        ? []
        : [p[activeMetric]!]
    )
  )

  const axis = axisBounds(values, activeMetric)

  const width = Math.max(180, chartWidth)
  const height = width < 500 ? 300 : 340

  const left = width < 500 ? 42 : 70
  const right = 18
  const top = 18
  const bottom = 44

  const plotWidth = Math.max(
    1,
    width - left - right
  )

  const plotHeight = height - top - bottom

  const x = (i: number) =>
    left +
    (
      comparison.quarters.length === 1
        ? plotWidth / 2
        : i /
            Math.max(1, comparison.quarters.length - 1) *
          plotWidth
    )

  const y = (v: number) =>
    top +
    (axis.max - v) /
      (axis.max - axis.min) *
      plotHeight

  const spacing =
    plotWidth /
    Math.max(1, comparison.quarters.length - 1)

    const tickEvery = Math.max(
    1,
    Math.ceil((width < 500 ? 100 : 67) / spacing)
  )

  const activeIndex =
    comparison.quarters.indexOf(active ?? '')

  const axisLabel = (v: number) =>
    activeMetric === 'relativeGrowth'
      ? `${number(v)}%`
      : v.toLocaleString(lang, {
          notation: 'compact',
          maximumFractionDigits: 1,
        })

  return (
    <section className="panel official-trends ot-dashboard">

      <h2>
        {label(
          '官方就业趋势',
          'Official employment trends',
          'Tendances officielles de l’emploi'
        )}
      </h2>

      <div className="ot-program">
        <strong>
          {label('专业', 'Program', 'Programme')}
        </strong>

        <div
          className="ot-buttons"
          role="group"
          aria-label={label(
            '专业',
            'Program',
            'Programme'
          )}
        >
          {programs.map(p => (
            <button
              key={p.id}
              type="button"
              aria-pressed={major === p.id}
              onClick={() => changeProgram(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="ot-program-content">

        <h3>
          {label(
            `探索：${programName}`,
            `Explore: ${programName}`,
            `Explorer : ${programName}`
          )}
        </h3>

        <div className="ot-filters">

          <div className="ot-occupation-picker">

            <strong>
              {label(
                '职业',
                'Occupation',
                'Profession'
              )}
            </strong>

            <button
              className="ot-select"
              type="button"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {selection === null
                ? label(
                    `全部相关职业 (${selected.length})`,
                    `All related occupations (${selected.length})`,
                    `Toutes les professions associées (${selected.length})`
                  )
                : label(
                    `已选 ${selected.length} 个职业`,
                    `${selected.length} occupations selected`,
                    `${selected.length} professions sélectionnées`
                  )}

              <span aria-hidden="true">
                {menuOpen ? '▴' : '▾'}
              </span>
            
            </button>

            {menuOpen && (
              <div className="ot-menu">

              
              <div className="ot-menu-actions">
              <button
                    type="button"
                    onClick={() => updateSelection(null)}
                  >
                    {label(
                      '全选',
                      'Select all',
                      'Tout sélectionner'
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => updateSelection([])}
                  >
                    {label(
                      '清空',
                      'Clear all',
                      'Tout désélectionner'
                    )}
                  </button>
                </div>

                {available.map(o => (
                  <label
                    className="ot-check"
                    key={o.noc_2021}
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(o.noc_2021)}
                      onChange={() =>
                        toggleOccupation(o.noc_2021)
                      }
                    />

                    {name(o)}
                  </label>
                ))}

                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                >
                  {label('完成', 'Done', 'Terminé')}
                </button>

              </div>
            )}
          </div>

          <label className="ot-region">

            <strong>
              {label('地区', 'Region', 'Région')}
            </strong>

            <select
              value={region}
              onChange={e => {
                setRegion(e.target.value as Region)
                setActiveQuarter(null)
              }}
            >
              <option value="Canada">
                {label(
                  '加拿大全国',
                  'Canada',
                  'Canada'
                )}
              </option>

              <option value="Ontario">
                {label(
                  '安大略省',
                  'Ontario',
                  'Ontario'
                )}
              </option>
            </select>

          </label>
        </div>


        {selected.length > 1 && (
          <div
            className="ot-highlights"
            aria-label={label(
              '数据亮点',
              'Highlights',
              'Faits saillants'
            )}
          >

            <div>
              <small>
                {label(
                  '平均空缺最多',
                  'Most vacancies',
                  'Plus de postes vacants'
                )}
              </small>

              <strong>
                {mostVacancies?.summary.recentAverage != null
                  ? number(mostVacancies.summary.recentAverage)
                  : missing}
              </strong>

              <span>
                {mostVacancies
                  ? name(mostVacancies.occupation)
                  : '—'}
              </span>

              <small>
                {label(
                  '近四季度均值',
                  'Latest four-quarter average',
                  'Moyenne des quatre derniers trimestres'
                )}
              </small>

              {mostVacancies?.summary.lowQuality && (
                <small>{caution}</small>
              )}
            </div>

            <div>
              <small>
                {label(
                  '最高变化率',
                  'Highest growth rate',
                  'Taux de croissance le plus élevé'
                )}
              </small>

              <strong>
                {fastestGrowth?.summary.changePercent != null
                  ? percent(fastestGrowth.summary.changePercent)
                  : missing}
              </strong>

              <span>
                {fastestGrowth
                  ? name(fastestGrowth.occupation)
                  : '—'}
              </span>

              <small>
                {label(
                  '前后四季度均值比较',
                  'Four quarters vs. prior four',
                  'Quatre trimestres contre les quatre précédents'
                )}
              </small>

              {fastestGrowth?.summary.lowQuality && (
                <small>{caution}</small>
              )}
            </div>

            <div>
              <small>
                {label(
                  '最高工资中位数 · 多伦多',
                  'Highest median wage · Toronto',
                  'Salaire médian le plus élevé · Toronto'
                )}
              </small>

              <strong>
                {highestMedianWage?.toronto?.hourly_wage_median != null
                  ? `CAD ${highestMedianWage.toronto.hourly_wage_median.toLocaleString(lang, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}/h`
                  : missing}
              </strong>

              <span>
                {highestMedianWage
                  ? name(highestMedianWage.occupation)
                  : '—'}
              </span>

              <small>
                {label(
                  '在职时薪 · Job Bank',
                  'Workers’ hourly wage · Job Bank',
                  'Salaire horaire · Guichet-Emplois'
                )}
              </small>

              {wageSource && (
                <a href={wageSource.url}>
                  {wageSource.reference_period}
                </a>
              )}
            </div>

          </div>
        )}

        {selected.length > 1 && (
          <p className="note">
            {label(
              '亮点按已选职业计算；空缺及增长排名仅纳入同一时期且可比较的数据，工资仅比较有数据的职业。',
              'Highlights use selected occupations. Vacancy and growth rankings use comparable periods only; wages use available Toronto data.',
              'Les classements portent sur les professions sélectionnées, les périodes comparables et les salaires disponibles à Toronto.'
            )}
          </p>
        )}

        <p className="ot-conclusion" role="status">
          {conclusion}
        </p>

        {comparison.series.some(
          s => s.summary.lowQuality
        ) && (
          <p className="note">{caution}</p>
        )}

        <div className="ot-chart-frame">

          <div className="ot-chart-heading">

            <div>
              <h3>
                {label(
                  '季度趋势',
                  'Quarterly trends',
                  'Tendances trimestrielles'
                )}
              </h3>

              <small>
                {regionName} · {trendDisplayFrom}
                {latestQuarter
                  ? ` – ${latestQuarter}`
                  : ''}
              </small>
            </div>

            {selected.length > 1 && (
              <div
                className="ot-buttons ot-metric"
                role="group"
                aria-label={label(
                  '统计指标',
                  'Metric',
                  'Indicateur'
                )}
              >

                <button
                  type="button"
                  aria-pressed={activeMetric === 'vacancies'}
                  onClick={() => setMetric('vacancies')}
                >
                  {label(
                    '职位空缺',
                    'Job Vacancies',
                    'Postes vacants'
                  )}
                </button>

                <button
                  type="button"
                  aria-pressed={activeMetric === 'relativeGrowth'}
                  onClick={() => setMetric('relativeGrowth')}
                >
                  {label(
                    '相对增长',
                    'Relative Growth',
                    'Croissance relative'
                  )}
                </button>

              </div>
            )}

          </div>

          <p className="note">
            {activeMetric === 'vacancies'
              ? label(
                  '职位空缺数量（非就业率）',
                  'Number of vacancies (not an employment rate)',
                  'Nombre de postes vacants (pas un taux d’emploi)'
                )
              : label(
                  `相对 ${trendDisplayFrom} 的百分比变化；非前后四季增长率。`,
                  `Percentage change from ${trendDisplayFrom}; not the four-quarter comparison.`,
                  `Variation depuis ${trendDisplayFrom} ; distincte de la comparaison sur quatre trimestres.`
                )}
          </p>
          <button
            type="button"
            className="ot-legend-toggle"
            aria-expanded={legendOpen}
            onClick={() => setLegendOpen(!legendOpen)}
          >
            {legendOpen
              ? label('收起图例', 'Hide legend', 'Masquer la légende')
              : label('展开图例', 'Show legend', 'Afficher la légende')}
            {legendOpen ? ' ▲' : ' ▼'}
          </button>
          <div
            className={`ot-legend ${legendOpen ? 'is-open' : ''}`}
            aria-label={label('图例', 'Chart legend', 'Légende')}
          >

            {comparison.series.map(s => {
              const style = appearance(s.noc)

              const shown = !hidden.includes(s.noc)

              const unavailable = !s.points.some(
                p => p[activeMetric] !== null
              )

              return (
                <button
                  key={s.noc}
                  type="button"
                  aria-pressed={shown}
                  onClick={() =>
                    setHidden(old =>
                      shown
                        ? [...old, s.noc]
                        : old.filter(n => n !== s.noc)
                    )
                  }
                >
                  <svg
                    width="28"
                    height="12"
                    viewBox="0 0 28 12"
                    aria-hidden="true"
                  >
                    <line
                      x1="1"
                      y1="6"
                      x2="27"
                      y2="6"
                      stroke={style.color}
                      strokeWidth="3"
                      strokeDasharray={style.dash || undefined}
                    />
                  </svg>

                  <span>
                    {name(s.occupation)}
                    {unavailable && ` · ${missing}`}
                  </span>
                </button>
              )
            })}

          </div>

                    {activeMetric === 'relativeGrowth' &&
            visible.some(s => s.baselineValue === null) && (
              <p className="note">
                {label(
                  '基准季度数据缺失或为零的职业无法计算相对增长率。',
                  'Relative growth is unavailable when the baseline is missing or zero.',
                  'La croissance relative est indisponible si la valeur de référence est manquante ou nulle.'
                )}
              </p>
            )}

          {activeMetric === 'relativeGrowth' &&
            visible.some(s =>
              s.baselineValue !== null && s.baselineLowQuality
            ) && (
              <p className="note">
                {label(
                  '部分职业的基准季度为 E 级数据，其相对增长率均需谨慎解读。',
                  'Some occupations use E-rated baseline data. Interpret their relative growth rates with caution.',
                  'Certaines professions utilisent des données de référence de qualité E. Interprétez leur croissance relative avec prudence.'
                )}
              </p>
            )}
        



              <div
                
        className="ot-plot"
        ref={chartRef}
        onPointerMove={e => {
          if (e.pointerType !== 'mouse') return

          const rect = e.currentTarget.getBoundingClientRect()
          const mx = e.clientX - rect.left
          const my = e.clientY - rect.top

          let nearest: string | null = null
          let minDistance = 12

          for (const s of visible) {
            s.points.forEach((p, i) => {
              const value = p[activeMetric]

              if (value === null) return

              const px = x(i)
              const py = y(value)

              let distance = Math.hypot(mx - px, my - py)

              const next = s.points[i + 1]
              const nextValue = next?.[activeMetric]

              if (nextValue != null) {
                const dx = x(i + 1) - px
                const dy = y(nextValue) - py

                const t = Math.max(
                  0,
                  Math.min(
                    1,
                    ((mx - px) * dx + (my - py) * dy) /
                      (dx * dx + dy * dy || 1)
                  )
                )

                distance = Math.min(
                  distance,
                  Math.hypot(
                    mx - (px + t * dx),
                    my - (py + t * dy)
                  )
                )
              }

              if (distance < minDistance) {
                minDistance = distance
                nearest = s.noc
              }
            })
          }

          setHoveredLine(nearest)

          setTooltip(
            nearest
              ? { noc: nearest, x: mx, y: my }
              : null
          )
        }}
                    onClick={e => {
              const rect = e.currentTarget.getBoundingClientRect()
              const mx = e.clientX - rect.left
              const my = e.clientY - rect.top

              let nearest: string | null = null
              let minDistance = 20

              for (const s of visible) {
                s.points.forEach((p, i) => {
                  const value = p[activeMetric]

                  if (value === null) return

                  const distance = Math.hypot(
                    mx - x(i),
                    my - y(value)
                  )

                  if (distance < minDistance) {
                    minDistance = distance
                    nearest = s.noc
                  }
                })
              }

              setHoveredLine(nearest)
              setTooltip(
                nearest
                  ? { noc: nearest, x: mx, y: my }
                  : null
              )
            }}
            onPointerLeave={e => {
              if (e.pointerType === 'mouse') {
                setHoveredLine(null)
                setTooltip(null)
              }
            }}
      >
            {values.length > 0 ? (
              <svg
                width="100%"
                height={height}
                viewBox={`0 0 ${width} ${height}`}
                role="group"
                aria-label={label(
                  '季度趋势折线图',
                  'Quarterly trend chart',
                  'Graphique des tendances'
                )}
              >

                {axis.ticks.map(v => (
                  <g key={v}>
                    <line
                      x1={left}
                      x2={width - right}
                      y1={y(v)}
                      y2={y(v)}
                      stroke="currentColor"
                      opacity={v === 0 ? 0.28 : 0.12}
                    />

                    <text
                      x={left - 7}
                      y={y(v) + 4}
                      textAnchor="end"
                      className="ot-axis"
                    >
                      {axisLabel(v)}
                    </text>
                  </g>
                ))}

                {activeIndex >= 0 && (
                  <line
                    x1={x(activeIndex)}
                    x2={x(activeIndex)}
                    y1={top}
                    y2={height - bottom}
                    stroke="currentColor"
                    strokeDasharray="4 4"
                    opacity={0.4}
                  />
                )}


                {visible.map(s => {
                  const style = appearance(s.noc)
                
                  const isHovered = hoveredLine === s.noc
                  const isDimmed = hoveredLine !== null && !isHovered

                  let path = ''
                  let continuing = false

                  s.points.forEach((p, i) => {
                    const v = p[activeMetric]

                    if (v === null) {
                      continuing = false
                      return
                    }

                    path +=
                      `${continuing ? ' L' : ' M'} ${x(i)} ${y(v)}`

                    continuing = true
                  })

                  return (
                    <g
                      key={s.noc}
                      opacity={isDimmed ? 0.60 : 1}
                    >

                    <path
                        d={path}
                        fill="none"
                        stroke={style.color}
                        strokeWidth={isHovered ? 4 : 2.4}
                        strokeDasharray={isHovered ? 'none' : style.dash || undefined}
                        strokeLinejoin="round"
                      />

                      {s.points.map((p, i) =>
                        p[activeMetric] === null
                          ? null
                          : (
                              <circle
                                key={p.quarter}
                                cx={x(i)}
                                cy={y(p[activeMetric]!)}
                                r={active === p.quarter ? 4.5 : 3.2}
                                fill={
                                  p.lowQuality
                                    ? 'var(--ot-point-bg, #fff)'
                                    : style.color
                                }
                                stroke={style.color}
                                strokeWidth="1.8"
                              />
                            )
                      )}

                    </g>
                  )
                })}

                {comparison.quarters.map((q, i) => (
                  <g key={q}>

                    {visible.some(
                      s => s.points[i]?.vacancies === null
                    ) && (
                      <text
                        x={x(i)}
                        y={height - bottom + 14}
                        textAnchor="middle"
                        className="ot-axis"
                      >
                        ×
                      </text>
                    )}

                    {(width < 500
                      ? q.endsWith('Q1')
                      : i === 0 ||
                        i === comparison.quarters.length - 1 ||
                        (
                          i % tickEvery === 0 &&
                          comparison.quarters.length - 1 - i >= tickEvery
                        )
                    ) && (
                      <text
                        x={x(i)}
                        y={height - 8}
                        textAnchor={
                          i === 0
                            ? 'start'
                            : i === comparison.quarters.length - 1
                              ? 'end'
                              : 'middle'
                        }
                        className="ot-axis"
                      >
                      {width < 500 ? q.slice(2).replace('-', ' ') : q}
                      </text>
                    )}

                    <rect
                      x={i === 0 ? left : x(i) - spacing / 2}
                      y={top}
                      width={
                        comparison.quarters.length === 1
                          ? plotWidth
                          : i === 0 ||
                              i === comparison.quarters.length - 1
                            ? spacing / 2
                            : spacing
                      }
                      height={plotHeight}
                      fill="transparent"
                      role="button"
                      tabIndex={0}
                      aria-label={q}
                      onMouseEnter={() => setActiveQuarter(q)}
                      onClick={() => setActiveQuarter(q)}
                      onFocus={() => setActiveQuarter(q)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setActiveQuarter(q)
                        }
                      }}
                    />

                  </g>
                ))}

              </svg>
            ) : (
              <p role="status">
                {visible.length === 0
                  ? label(
                      '请选择或显示至少一个职业。',
                      'Select or show at least one occupation.',
                      'Sélectionnez ou affichez au moins une profession.'
                    )
                  : label(
                      '当前选择没有可绘制的数据。',
                      'No plottable data for this selection.',
                      'Aucune donnée à tracer pour cette sélection.'
                    )}
              </p>
            )}
                        {tooltip && visible.some(s => s.noc === tooltip.noc) && (
              <div
                className="ot-tooltip"
                style={{
                  left: Math.max(
                    0,
                    Math.min(
                      tooltip.x + 12,
                      Math.max(0, chartWidth - 228)
                    )
                  ),
                  top: Math.max(0, tooltip.y - 45),
                }}
              >
                {name(
                  visible.find(s => s.noc === tooltip.noc)?.occupation
                )}
              </div>
            )}

          </div>

          {comparison.quarters.length > 0 &&
            visible.length > 0 && (

              <div className="ot-details">

                <label>
                  {label(
                    '查看季度',
                    'View quarter',
                    'Voir le trimestre'
                  )}

                  {' '}

                  <select
                    value={active ?? ''}
                    onChange={e =>
                      setActiveQuarter(e.target.value)
                    }
                  >
                    {comparison.quarters.map(q => (
                      <option key={q}>{q}</option>
                    ))}
                  </select>
                </label>

                <div
                  className="ot-readings"
                  aria-live="polite"
                >

                  {visible.map(s => {
                    const point = s.points.find(
                      p => p.quarter === active
                    )

                    return (
                      <div key={s.noc}>

                        <span className="ot-reading-name">
                          <i
                            style={{
                              backgroundColor: appearance(s.noc).color,
                            }}
                            aria-hidden="true"
                          />

                          {name(s.occupation)}
                        </span>

                        <strong>
                          {point?.vacancies == null
                            ? missing
                            : `${number(point.vacancies, 0)} ${label(
                                '个空缺',
                                'vacancies',
                                'postes vacants'
                              )}`}
                        </strong>

                        {selected.length > 1 && (
                          <span>
                            {point?.relativeGrowth == null
                              ? '—'
                              : percent(point.relativeGrowth)}
                          </span>
                        )}

                        <small>
                          {point?.vacancies == null
                            ? label(
                                '未公布 / 不可用',
                                'Unavailable',
                                'Indisponible'
                              )
                            : point.lowQuality
                              ? label(
                                  '○ E · 谨慎使用',
                                  '○ E · Use with caution',
                                  '○ E · Prudence'
                                )
                              : `● ${point.quality ?? ''}`}
                        </small>

                      </div>
                    )
                  })}

                </div>
              </div>
            )}

          <p className="note">
            {label(
              '● 已公布　○ E 级，谨慎使用　× 至少一个职业该季度数据不可用（折线断开）',
              '● Published · ○ E: use with caution · × At least one occupation has unavailable data (line gap)',
              '● Publié · ○ E : prudence · × Donnée indisponible pour au moins une profession (interruption)'
            )}
          </p>

        </div>

        <p className="note">
          {label(
            '统计面向全部劳动力市场，不仅限于学生。职位空缺不代表就业成功率。',
            'Statistics cover the overall labour market, not just students. Vacancies do not measure hiring probability.',
            'Les statistiques couvrent tout le marché du travail, pas uniquement les étudiants. Les postes vacants ne mesurent pas la probabilité d’embauche.'
          )}
        </p>

        {statSource && (
          <p className="note">
            <a href={statSource.url}>
              Statistics Canada · 14-10-0443-01
            </a>

            {' · '}

            {label(
              '数据获取日期',
              'Retrieved',
              'Consulté le'
            )}

            {' '}{retrievedOn}

            {latestQuarter &&
              ` · ${label(
                '最新季度',
                'Latest quarter',
                'Dernier trimestre'
              )} ${latestQuarter}`}
          </p>
        )}

      </div>
    </section>
  )
}