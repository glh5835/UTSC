import { useLanguage } from '../../i18n/LanguageContext'
import { skillLabel, type CourseMapping } from './courseMap'
import './courseSkills.css'

const messages = {
  zh: { calendar: '校历', review: '课程反馈', topics: '知识点', varies: '专题或项目内容随学期变化', check: '工具待确认' },
  en: { calendar: 'Calendar', review: 'Course reports', topics: 'Topics', varies: 'Topics or projects vary by term', check: 'Tools unconfirmed' },
  fr: { calendar: 'Annuaire', review: 'Retours de cours', topics: 'Thèmes', varies: 'Le sujet ou le projet varie selon le trimestre', check: 'Outils à confirmer' },
}

const context: Record<string, [string, string, string]> = {
  CSCB20H3: ['不可与 C、D 级 CSC 课程同修，也不能在其后修读。', 'Take this before any C- or D-level CSC course, never concurrently.', 'À suivre avant tout cours CSC de niveau C ou D, jamais en parallèle.'],
  STAB52H3: ['校历包含统计模拟。2026 秋修课反馈未使用统计软件。', 'The calendar covers simulation. No software was reported in Fall 2026.', 'L’annuaire inclut la simulation. Aucun logiciel signalé à l’automne 2026.'],
  MATB41H3: ['校历列有约束极值。关于微分方程的反馈仍需核对课号。', 'The calendar covers constrained extrema. The course code for the differential equations report needs verification.', 'L’annuaire cite les extrema sous contraintes. Le code associé aux équations différentielles reste à vérifier.'],
  CSCD01H3: ['工具为推荐基础，实际使用取决于项目。', 'Recommended background only. Tools vary by project.', 'Connaissances recommandées. Les outils varient selon le projet.'],
  STAB40H3: ['该次修课反馈未使用 Excel。', 'No Excel use was reported for this offering.', 'Aucune utilisation d’Excel signalée pour cette session.'],
  STAD80H3: ['该学期以生成模型为主，未指定软件。', 'This offering focused on generative models with no specific software listed.', 'Ce trimestre portait sur les modèles génératifs, sans logiciel précisé.'],
}

export function CourseSkills({ course: c, compact = false }: { course: CourseMapping; compact?: boolean }) {
  const { lang } = useLanguage()
  const m = messages[lang]
  const label = (s: string) => skillLabel(s, lang)
  const separator = lang === 'zh' ? '、' : ', '
  const note = context[c.id]?.[lang === 'zh' ? 0 : lang === 'en' ? 1 : 2]
  const [year, season] = c.term.split(' ')
  const term = season && lang !== 'zh' ? label(season) + ' ' + year : c.term
  const unresolved = c.scope === '待确认' || c.scope.endsWith('待核')
  const reviewLabel = ['审核补充', '校历说明'].includes(c.scope) ? m.review : label(c.scope)
  const calendarLabel = ['CSCC24H3', 'STAC32H3', 'STAC33H3'].includes(c.id) ? label('校历举例') : m.calendar
  const review = c.review.filter(t => !c.calendar.includes(t))
  if (compact) {
    const brief = (tools: readonly string[]) => tools.slice(0, 3).map(label).join(separator) + (tools.length > 3 ? '…' : '')
    return <span className="cm-compact">
      <span>{c.topics.map(label).join(separator) || m.varies}</span>
      {c.calendar.length > 0 && <span>{calendarLabel} · {brief(c.calendar)}</span>}
      {review.length > 0 && <span>{reviewLabel} {term} · {brief(review)}</span>}
      {c.scope === '待确认' && <span>{m.check}</span>}
    </span>
  }
  return <div className="cm-info">
    <div className="cm-tags" aria-label={m.topics}>
      {c.topics.length ? c.topics.map(t => <span key={t}>{label(t)}</span>) : <small>{m.varies}</small>}
    </div>
    {c.calendar.length > 0 && <div className="cm-line"><b>{calendarLabel}</b><span>{c.calendar.map(label).join(separator)}</span></div>}
    {review.length > 0 && <div className="cm-line" data-warning={unresolved}>
      <b>{reviewLabel}{term && ' · ' + term}</b><span>{review.map(label).join(separator)}</span>
    </div>}
    {unresolved && !review.length && <small className="cm-warning">{c.scope === '待确认' ? m.check : label(c.scope)}</small>}
    {note && <small>{note}</small>}
  </div>
}
