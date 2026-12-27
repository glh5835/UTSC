import { useState } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import {
  getOccupations,
  getQuarterlyTrend,
  getTrendSummary,
  sources,
  retrievedOn,
  type Major,
  type Region,
} from './officialTrends'

type QuarterPoint = ReturnType<typeof getQuarterlyTrend>[number]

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

function quarterNumber(quarter: string) {
  const [year, q] = quarter.split('-Q')
  return Number(year) * 4 + Number(q) - 1
}

export function OfficialTrends() {
  const { lang } = useLanguage()

  const label = (zh: string, en: string, fr: string) =>
    ({ zh, en, fr })[lang]

  const [major, setMajor] = useState<Major>('all')
  const [noc, setNoc] = useState('21211')
  const [region, setRegion] = useState<Region>('Canada')
  const [selectedQuarter, setSelectedQuarter] =
    useState<string | null>(null)

  const occupations = getOccupations(major)

  const occupationName = (
    occupation: (typeof occupations)[number]
  ) =>
    lang === 'zh'
      ? occupation.name_zh
      : lang === 'fr'
        ? frenchNames[occupation.noc_2021] ?? occupation.name_en
        : occupation.name_en

  const occupation = occupations.find(o => o.noc_2021 === noc)
  const quarters = getQuarterlyTrend(noc, region)
  const summary = getTrendSummary(noc, region)

  const number = (value: number) =>
    value.toLocaleString(lang, {
      maximumFractionDigits: 1,
    })

  const regionName = region === 'Canada'
    ? label('加拿大', 'Canada', 'Canada')
    : label('安大略省', 'Ontario', 'Ontario')

  const name = occupation ? occupationName(occupation) : noc

  const change = summary.changePercent

  const conclusion = !summary.comparable || change == null
    ? label(
        '目前数据不足或不可直接比较。',
        'Insufficient or non-comparable data.',
        'Données insuffisantes ou non comparables.'
      )
    : label(
        `${regionName}的${name}近四季度平均职位空缺较此前四季度${change > 0 ? '增加' : change < 0 ? '减少' : '变化'} ${number(Math.abs(change))}%。`,
        `${name} in ${regionName}: average vacancies changed by ${number(change)}% compared with the preceding four quarters.`,
        `${name} en ${regionName} : variation de ${number(change)} % par rapport aux quatre trimestres précédents.`
      )

  const width = 720
  const height = 300
  const left = 65
  const right = 25
  const top = 25
  const bottom = 45

  const chartWidth = width - left - right
  const chartHeight = height - top - bottom

  const maximum = Math.max(
    1,
    ...quarters.map(q => q.vacancies ?? 0)
  )

  const step = Math.max(
    1,
    Math.ceil(maximum / 400) * 100
  )

  const ceiling = step * 4

  const firstQuarter = quarters[0]?.quarter ?? '2024-Q1'
  const lastQuarter = quarters.at(-1)?.quarter ?? firstQuarter

  const first = quarterNumber(firstQuarter)
  const last = quarterNumber(lastQuarter)

  const x = (quarter: string) =>
    left + (
      (quarterNumber(quarter) - first) /
      Math.max(1, last - first)
    ) * chartWidth

  const y = (value: number) =>
    top + chartHeight - (value / ceiling) * chartHeight

  const segments: QuarterPoint[][] = []
  let segment: QuarterPoint[] = []

  for (const point of quarters) {
    const previous = segment.at(-1)

    if (
      previous &&
      quarterNumber(point.quarter) !==
        quarterNumber(previous.quarter) + 1
    ) {
      segments.push(segment)
      segment = []
    }

    if (point.vacancies == null) {
      if (segment.length) segments.push(segment)
      segment = []
    } else {
      segment.push(point)
    }
  }

  if (segment.length) segments.push(segment)

  const active = quarters.find(
    q => q.quarter === selectedQuarter
  )

  const source = sources.find(
    s => s.source_id === 'statcan_job_vacancies'
  )

  return (
    <section className="panel official-trends">
      <h2>
        {label(
          '官方就业趋势',
          'Official employment trends',
          'Tendances officielles de l’emploi'
        )}
      </h2>

      <div className="official-controls">
        <label>
          {label('专业', 'Program', 'Programme')}

          <select
            value={major}
            onChange={e => {
              const next = e.target.value as Major
              setMajor(next)

              const available = getOccupations(next)

              if (!available.some(o => o.noc_2021 === noc)) {
                setNoc(available[0]?.noc_2021 ?? '')
              }

              setSelectedQuarter(null)
            }}
          >
            <option value="all">
              {label('全部专业', 'All programs', 'Tous les programmes')}
            </option>

            <option value="statistics">
              {label('统计学', 'Statistics', 'Statistique')}
            </option>

            <option value="computer_science">
              {label('计算机科学', 'Computer Science', 'Informatique')}
            </option>

            <option value="mathematics">
              {label('数学', 'Mathematics', 'Mathématiques')}
            </option>
          </select>
        </label>

        <label>
          {label('职业', 'Occupation', 'Profession')}

          <select
            value={noc}
            onChange={e => {
              setNoc(e.target.value)
              setSelectedQuarter(null)
            }}
          >
            {occupations.map(o => (
              <option key={o.noc_2021} value={o.noc_2021}>
                {occupationName(o)}
              </option>
            ))}
          </select>
        </label>

        <label>
          {label('地区', 'Region', 'Région')}

          <select
            value={region}
            onChange={e => {
              setRegion(e.target.value as Region)
              setSelectedQuarter(null)
            }}
          >
            <option value="Canada">
              {label('加拿大全国', 'Canada', 'Canada')}
            </option>

            <option value="Ontario">
              {label('安大略省', 'Ontario', 'Ontario')}
            </option>
          </select>
        </label>
      </div>

      <p role="status">
        <strong>{conclusion}</strong>
      </p>

      {summary.lowQuality && (
        <p className="note">
          {label(
            '比较期间包含低质量数据，请谨慎解读。',
            'The comparison includes low-quality observations.',
            'La comparaison comprend des données de faible qualité.'
          )}
        </p>
      )}

      <p className="note">
        {label(
          '统计涵盖所有求职人群，不仅限于学生。',
          'These statistics cover all job seekers, not only students.',
          'Ces statistiques concernent tous les chercheurs d’emploi, et pas uniquement les étudiants.'
        )}
      </p>

      <h3>
        {label(
          '季度职位空缺',
          'Quarterly job vacancies',
          'Postes vacants par trimestre'
        )}
      </h3>

      {quarters.some(q => q.vacancies != null) ? (
        <>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            width="100%"
            role="group"
            aria-label={label(
              '季度职位空缺折线图',
              'Quarterly job vacancy chart',
              'Graphique des postes vacants'
            )}
          >
            {[0, 1, 2, 3, 4].map(i => {
              const value = i * step

              return (
                <g key={i}>
                  <line
                    x1={left}
                    x2={width - right}
                    y1={y(value)}
                    y2={y(value)}
                    stroke="currentColor"
                    opacity={0.12}
                  />

                  <text
                    x={left - 10}
                    y={y(value) + 4}
                    textAnchor="end"
                    fontSize="12"
                    fill="currentColor"
                  >
                    {number(value)}
                  </text>
                </g>
              )
            })}

            {segments.map((points, i) => (
              <polyline
                key={i}
                points={points.map(q =>
                  `${x(q.quarter)},${y(q.vacancies!)}`
                ).join(' ')}
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            ))}

            {quarters.map((q, i) => (
              <g key={q.quarter}>
                {q.vacancies != null && (
                  <circle
                    cx={x(q.quarter)}
                    cy={y(q.vacancies)}
                    r={selectedQuarter === q.quarter ? 6 : 4.5}
                    fill={q.lowQuality ? 'white' : '#2563eb'}
                    stroke="#2563eb"
                    strokeWidth="2"
                    role="button"
                    tabIndex={0}
                    aria-label={`${q.quarter}: ${number(q.vacancies)}, ${q.quality}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedQuarter(q.quarter)}
                    onMouseEnter={() => setSelectedQuarter(q.quarter)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedQuarter(q.quarter)
                      }
                    }}
                  >
                    <title>
                      {q.quarter}: {number(q.vacancies)} · {q.quality}
                    </title>
                  </circle>
                )}

                {q.vacancies == null && (
                  <text
                    x={x(q.quarter)}
                    y={height - bottom - 8}
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize="12"
                  >
                    ×
                  </text>
                )}

                {(i % 2 === 0 || i === quarters.length - 1) && (
                  <text
                    x={x(q.quarter)}
                    y={height - 12}
                    fontSize="11"
                    textAnchor="middle"
                    fill="currentColor"
                  >
                    {q.quarter}
                  </text>
                )}
              </g>
            ))}
          </svg>

          <p aria-live="polite">
            {active
              ? `${active.quarter}: ${
                  active.vacancies == null
                    ? label('暂无数据', 'No data', 'Aucune donnée')
                    : number(active.vacancies)
                } · ${label('质量', 'Quality', 'Qualité')} ${active.quality}`
              : label(
                  '点击数据点查看具体数字。',
                  'Select a data point to view its value.',
                  'Sélectionnez un point pour afficher sa valeur.'
                )}
          </p>

          <p className="note">
            {label(
              '● 正常数据　○ 低质量数据　× 未公布数据',
              '● Published data　○ Low quality　× Unavailable',
              '● Données publiées　○ Faible qualité　× Indisponibles'
            )}
          </p>
        </>
      ) : (
        <p role="status">
          {label(
            '该职业暂无历史数据。',
            'Historical data unavailable.',
            'Données historiques indisponibles.'
          )}
        </p>
      )}

      {source && (
        <p className="note">
          <a href={source.url}>
            Statistics Canada · 14-10-0443-01
          </a>
          {' · '}
          {label('数据获取日期', 'Retrieved', 'Consulté le')}
          {' '}{retrievedOn}
          {summary.latestQuarter && ` · ${summary.latestQuarter}`}
        </p>
      )}
    </section>
  )
}
