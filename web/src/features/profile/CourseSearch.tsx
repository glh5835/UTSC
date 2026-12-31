import type { UtscBundle } from '../../data/types'
import { useLanguage } from '../../i18n/LanguageContext'
import { useCatalogParams } from '../catalog/useCatalogParams'

export function useCourseSearch(bundle: UtscBundle | null) {
  const { params, update: updateParams } = useCatalogParams()
  const query = params.get('q') ?? ''

  function update(value: string, replace = true) {
    updateParams(next => {
      if (value) next.set('q', value)
      else next.delete('q')
    }, replace)
  }

  const term = query.trim().toLowerCase()
  const skills = new Map(bundle?.skills.map(skill => [skill.skill_id, skill]))
  const courses = bundle?.courses.filter(course => {
    if (!term) return true
    const keywords = course.candidate_skill_ids.flatMap(id => {
      const skill = skills.get(id)
      return skill ? [skill.label, ...skill.aliases] : [id]
    })
    return [course.course_id, course.title, ...keywords].some(value => value.toLowerCase().includes(term))
  }) ?? []

  return { courses, query, update }
}

export function CourseSearch({ query, update, count, total }: {
  query: string
  update: (value: string, replace?: boolean) => void
  count: number
  total: number
}) {
  const { t } = useLanguage()
  if (total === 0) return <p className="empty-state" role="status">{t('a3.course.empty')}</p>
  return <>
    <section className="panel catalog-filters" aria-label={t('nav.courses')}>
      <div className="catalog-filter-row">
        <label className="catalog-search">{t('catalog.courseSearch')}
          <input type="search" value={query} onChange={event => update(event.target.value)} />
        </label>
        <button type="button" disabled={!query} onClick={() => update('', false)}>{t('market.clearFilters')}</button>
      </div>
    </section>
    <p className={count ? 'catalog-count' : 'empty-state'} role="status">
      {count ? t('catalog.results', { count }) : t('catalog.noCourses')}
    </p>
  </>
}
