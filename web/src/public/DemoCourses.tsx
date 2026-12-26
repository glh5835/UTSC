import { useResultMotion } from '../components/useResultMotion'
import { Link } from 'react-router-dom'
import { useCatalogParams } from '../features/catalog/useCatalogParams'
import { COURSE_MAP, matchesCourse } from '../features/planner/courseMap'
import { CourseSkills } from '../features/planner/CourseSkills'
import { useLanguage } from '../i18n/LanguageContext'
import './demoCourses.css'

const PAGE_SIZE = 12
const SUBJECTS = ['CSC', 'MAT', 'STA'] as const
const messages = {
  zh: {
    note: '工具可能随学期变化，选课前请核对当期大纲。',
    search: '搜课号、课程名、知识点或工具', subject: '学科', all: '全部学科',
    CSC: '计算机科学', MAT: '数学', STA: '统计学',
    calendar: '官方校历', plan: '加入排课', more: '显示更多课程', clear: '清空筛选',
    count: (n: number) => `找到 ${n} 门课程`,
  },
  en: {
    note: 'Tools can change by term. Check the current syllabus before enrolling.',
    search: 'Search by code, title, topic or tool', subject: 'Subject', all: 'All subjects',
    CSC: 'Computer Science', MAT: 'Mathematics', STA: 'Statistics',
    calendar: 'Calendar', plan: 'Add to plan', more: 'Show more courses', clear: 'Clear filters',
    count: (n: number) => `${n} ${n === 1 ? 'course' : 'courses'} found`,
  },
  fr: {
    note: 'Les outils varient selon le trimestre. Vérifiez le plan de cours avant de vous inscrire.',
    search: 'Code, titre, sujet ou outil', subject: 'Discipline', all: 'Toutes les disciplines',
    CSC: 'Informatique', MAT: 'Mathématiques', STA: 'Statistique',
    calendar: 'Annuaire', plan: 'Ajouter au plan', more: 'Afficher plus de cours', clear: 'Effacer les filtres',
    count: (n: number) => `${n} cours ${n === 1 ? 'trouvé' : 'trouvés'}`,
  },
}

export function DemoCourses() {
  const { t, lang } = useLanguage()
  const m = messages[lang]
  const { params, update } = useCatalogParams()
  const resultCount = useResultMotion<HTMLParagraphElement>(params.toString())
  const query = params.get('q') ?? ''
  const subject = SUBJECTS.find(value => value === params.get('subject')) ?? ''
  const limit = Math.max(PAGE_SIZE, Math.floor(Number(params.get('limit')) || 0))
  const results = COURSE_MAP.filter(course => course.id.startsWith(subject) && matchesCourse(course, query))

  function filter(q: string, department: string, replace = false) {
    update(next => {
      if (q) next.set('q', q)
      else next.delete('q')
      if (department) next.set('subject', department)
      else next.delete('subject')
      next.delete('limit')
    }, replace)
  }

  return <div className="demo-courses">
    <div className="dc-heading">
      <h1>{t('nav.courses')}</h1>
      <Link to="/planner">{t('plan.title')} <span aria-hidden="true">→</span></Link>
    </div>
    <p className="dc-note"><strong>UTSC 2026–27</strong> {m.note}</p>
    <div className="dc-filters" role="search" aria-label={t('nav.courses')}>
      <div className="dc-fields">
        <label className="dc-search">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
          </svg>
          <input type="search" aria-label={m.search} placeholder={m.search} value={query}
            onChange={event => filter(event.target.value, subject, true)} />
        </label>
        <select value={subject} aria-label={m.subject} onChange={event => filter(query, event.target.value)}>
          <option value="">{m.all}</option>
          {SUBJECTS.map(value => <option key={value} value={value}>{value} — {m[value]}</option>)}
        </select>
      </div>
      <div className="dc-shortcuts">
        {['SQL', 'Python', 'R'].map(tool => {
          const active = query.trim().toLowerCase() === tool.toLowerCase()
          return <button type="button" key={tool} aria-pressed={active}
            onClick={() => filter(active ? '' : tool, subject)}>{tool}</button>
        })}
        {(query || subject) && <button className="dc-clear" type="button" onClick={() => filter('', '')}>{m.clear}</button>}
      </div>
    </div>
    <p ref={resultCount} className="dc-count" role="status">{results.length ? m.count(results.length) : t('catalog.noCourses')}</p>
    {results.slice(0, limit).map(course => (
      <article key={course.id} className="dc-course" aria-labelledby={`title-${course.id}`}>
        <div>
          <h2 id={`title-${course.id}`}><span>{course.id}</span> <span lang="en">{course.title}</span></h2>
          <CourseSkills course={course} />
        </div>
        <div className="dc-actions">
          <Link to={`/planner?course=${course.id}`} aria-label={`${m.plan} ${course.id}`}>
            <span aria-hidden="true">+</span> {m.plan}
          </Link>
          <a href={`https://utsc.calendar.utoronto.ca/course/${course.id.toLowerCase()}`} target="_blank" rel="noreferrer"
            aria-label={`${m.calendar} ${course.id}`}>{m.calendar} <span aria-hidden="true">↗</span></a>
        </div>
      </article>
    ))}
    {results.length > limit && <button type="button" className="dc-more"
      onClick={() => update(next => next.set('limit', String(limit + PAGE_SIZE)), true)}>{m.more}</button>}
  </div>
}
