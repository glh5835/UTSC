import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLanguage } from '../../i18n/LanguageContext'
import { labelFor, ROLE_LABELS } from '../../data/labels'
import type { Skill } from '../../data/types'
import type { CanonicalRoleId } from './criteria'
import { assignColors, SHAPE_LIMIT, VISIBLE_SKILLS, type SkillBars } from './compareCharts'
import { formatPercent, type RoleComparisonRow } from './stats'
import { useDrawing } from './useDrawing'
import './compareCharts.css'

interface ChartProps {
  rows: RoleComparisonRow[]
  groups: SkillBars[]
  names: ReadonlyMap<string, string>
  colors: ReadonlyMap<CanonicalRoleId, number>
  drawing: string
}

const percent = (rate: number | null) => rate ? formatPercent(rate) : '0%'

/** Two lines at most, split at the space nearest the middle. */
function twoLines(text: string): string[] {
  if (text.length <= 14) return [text]
  const gaps = [...text.matchAll(/ /g)].map(match => match.index)
  if (!gaps.length) return [text]
  const cut = gaps.reduce((best, gap) => Math.abs(gap - text.length / 2) < Math.abs(best - text.length / 2) ? gap : best)
  return [text.slice(0, cut), text.slice(cut + 1)]
}

/** One outline per role over the most mentioned skills. The rings carry the exact values. */
function Radar({ rows, groups, names, colors, drawing }: ChartProps) {
  const target = useDrawing<HTMLDivElement>(drawing)
  const [width, setWidth] = useState(560)
  useLayoutEffect(() => {
    const element = target.current
    if (!element) return
    const measure = () => { if (element.clientWidth) setWidth(element.clientWidth) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [target])

  const narrow = width < 520
  const radius = narrow ? width / 2 - 34 : 165
  const cx = width / 2, cy = radius + 34
  const spoke = (index: number, rate: number) => {
    const angle = -Math.PI / 2 + index * 2 * Math.PI / groups.length
    return [cx + Math.cos(angle) * radius * rate, cy + Math.sin(angle) * radius * rate]
  }
  const height = Math.max(...groups.map((_, index) => spoke(index, 1)[1])) + 44
  const outline = (rates: number[]) => 'M' + rates.map((rate, index) => spoke(index, rate).map(value => value.toFixed(1)).join(' ')).join('L') + 'Z'
  const drawn = rows.filter(row => row.stats.d > 0)
  return <div ref={target} className="cc-radar" aria-hidden="true">
    <svg viewBox={`0 0 ${width} ${height}`} height={height}>
      {[.25, .5, .75, 1].map(rate => <path key={rate} className="cc-grid" d={outline(groups.map(() => rate))} />)}
      {groups.map(({ skillId }, index) => {
        const [x, y] = spoke(index, 1)
        const side = Math.abs(x - cx) < 9 ? 0 : Math.sign(x - cx)
        const lines = twoLines(names.get(skillId)!)
        const above = y <= cy + 1
        // Beside the corner when there is room; on phones above or below it, held inside the edge.
        const labelX = !side ? x : narrow ? (side > 0 ? width : 0) : x + side * 12
        const first = side && !narrow ? y + 5 - (lines.length - 1) * 9
          : above ? y - 14 - (lines.length - 1) * 17 : y + 23
        return <g key={skillId}>
          <line className="cc-grid" x1={cx} y1={cy} x2={x} y2={y} />
          <text textAnchor={!side ? 'middle' : (side > 0) === narrow ? 'end' : 'start'}>
            {lines.map((line, row) => <tspan key={line} x={labelX} y={first + row * 17}>{line}</tspan>)}
          </text>
        </g>
      })}
      {drawn.map((row, order) => {
        const at = order * 650
        const rates = groups.map(group => group.bars.find(bar => bar.roleId === row.roleId)!.rate ?? 0)
        const d = outline(rates)
        return <g key={row.roleId} data-color={colors.get(row.roleId)}>
          <path className="cc-area" d={d} data-draw="fade" data-at={at + 1200} data-for={600} />
          <path className="cc-outline" d={d} data-draw="line" data-pen="" data-at={at} data-for={1500} />
          <circle className="cc-pen" r="7" />
          {rates.map((rate, index) => {
            const [x, y] = spoke(index, rate)
            return <circle key={groups[index].skillId} className="cc-corner" cx={x} cy={y} r="5"
              data-draw="dot" data-at={at + 1500 * (index + .5) / rates.length} data-for={350} />
          })}
        </g>
      })}
    </svg>
  </div>
}

/** One small dial per skill, one ring per role, clockwise from the top. */
function Rings({ groups, names, colors, drawing }: Omit<ChartProps, 'rows'>) {
  const { t, lang } = useLanguage()
  const target = useDrawing<HTMLUListElement & HTMLElement>(drawing)
  return <ul ref={target} className="cc-rings">{groups.map((group, index) => <li key={group.skillId}>
    <svg viewBox="0 0 136 136" aria-hidden="true">{group.bars.map((bar, order) => {
      const radius = 61 - order * 15, rate = bar.rate ?? 0
      const angle = Math.min(rate, .9999) * 2 * Math.PI
      const at = (index % VISIBLE_SKILLS) * 120 + order * 140
      return <g key={bar.roleId} data-color={colors.get(bar.roleId)}>
        <circle className="cc-ring-track" cx="68" cy="68" r={radius} />
        {rate > 0 && <path className="cc-ring" data-draw="line" data-at={at} data-for={1000}
          d={`M68 ${68 - radius}A${radius} ${radius} 0 ${rate > .5 ? 1 : 0} 1 ${(68 + Math.sin(angle) * radius).toFixed(2)} ${(68 - Math.cos(angle) * radius).toFixed(2)}`} />}
      </g>
    })}</svg>
    <h3>{names.get(group.skillId)}</h3>
    <ul>{group.bars.map((bar, order) => <li key={bar.roleId} data-color={colors.get(bar.roleId)}>
      <span>{labelFor(ROLE_LABELS, bar.roleId, lang)}</span>
      {bar.d === 0 ? <small>{t('market.noAnalyzableDataShort')}</small>
        : <strong data-draw="fade" data-at={(index % VISIBLE_SKILLS) * 120 + order * 140 + 600} data-for={300}>{percent(bar.rate)}</strong>}
    </li>)}</ul>
  </li>)}</ul>
}

/** Skills by roles. The circle's area follows the rate, so any number of roles stays readable. */
function Bubbles({ rows, groups, names, drawing, title }: Omit<ChartProps, 'colors'> & { title: string }) {
  const { t, lang } = useLanguage()
  const target = useDrawing<HTMLDivElement>(drawing)
  return <div ref={target} className="cc-bubbles" tabIndex={0} role="region" aria-label={title}>
    <table>
      <thead><tr><th scope="col">{t('compare.col.metric')}</th>{rows.map(row =>
        <th scope="col" key={row.roleId}>{labelFor(ROLE_LABELS, row.roleId, lang)}</th>)}</tr></thead>
      <tbody>{groups.map((group, index) => <tr key={group.skillId}>
        <th scope="row">{names.get(group.skillId)}</th>
        {group.bars.map((bar, order) => <td key={bar.roleId}>{bar.d === 0
          ? <small>{t('market.noAnalyzableDataShort')}</small>
          : <><svg viewBox="0 0 48 48" aria-hidden="true">{bar.n > 0 && <circle cx="24" cy="24" r={(23 * Math.sqrt(bar.rate ?? 0)).toFixed(2)}
            data-draw="dot" data-at={(index % VISIBLE_SKILLS) * 90 + Math.min(order, 6) * 110} data-for={650} />}</svg>
          <span>{percent(bar.rate)}</span></>}</td>)}
      </tr>)}</tbody>
    </table>
  </div>
}

/** Up to three roles: a radar for the overall shape, rings for the values. More: a bubble table. */
export function CompareChart({ rows, groups, skills, drawing, title }: {
  rows: RoleComparisonRow[]
  groups: SkillBars[]
  skills: Skill[]
  /** A new value draws every chart again. */
  drawing: string
  title: string
}) {
  const { t, lang } = useLanguage()
  const [expanded, setExpanded] = useState(false)
  const previous = useRef<ReadonlyMap<CanonicalRoleId, number>>(new Map())
  const colors = assignColors(previous.current, rows.map(row => row.roleId))
  useEffect(() => { if (colors.size) previous.current = colors })
  const labels = new Map(skills.map(skill => [skill.skill_id, skill.label]))
  const names = new Map(groups.map(({ skillId }) => [skillId, labels.get(skillId) ?? t('a3.profile.unknownSkill')]))
  const top = groups.slice(0, VISIBLE_SKILLS)
  const shown = expanded ? groups : top
  const shapes = rows.length <= SHAPE_LIMIT
  // Two skills make a line, not a shape.
  const radar = shapes && top.length > 2
  const common = { rows, names, colors, drawing }
  let chart: ReactNode
  if (shapes) chart = <>{radar && <Radar {...common} groups={top} />}<Rings {...common} groups={shown} /></>
  else chart = <Bubbles {...common} groups={shown} title={title} />
  return <div className="cc-chart">
    <ul className="cc-legend">{rows.map(row => <li key={row.roleId} data-color={colors.get(row.roleId)}>
      <strong>{labelFor(ROLE_LABELS, row.roleId, lang)}</strong>
      <span>{t('compare.row.sample')} {row.stats.f} · {t('compare.row.analyzable')} {row.stats.d}</span>
    </li>)}</ul>
    {chart}
    {groups.length > VISIBLE_SKILLS && <button type="button" className="cc-more" aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}>{t(expanded ? 'overview.less' : 'overview.more')} ({groups.length})</button>}
    <p className="note">{radar ? t('compare.shapeNote', { count: top.length }) : t(shapes ? 'compare.ringNote' : 'compare.bubbleNote')}</p>
  </div>
}
