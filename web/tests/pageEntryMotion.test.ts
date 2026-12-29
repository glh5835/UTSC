import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = (path: string) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

describe('accepted page-section entrance motion', () => {
  it('imports the exact original result-enter timing and keyframes, gated by reduced motion', () => {
    const css = source('components/pageMotion.css')
    expect(source('styles.css')).toContain("@import './components/pageMotion.css';")
    expect(css).toContain('@media screen and (prefers-reduced-motion: no-preference) {')
    expect(css).toContain(`.guide-deck article:not([inert]) > :is(h2,p,a), .dc-course, .planner-year,
  .planner-catalog-list, .ph-list, .my-space-grid, .ov-weekly,
  .site-main > :is(.mc-dataset, .mc-roles, .market-filter-summary, .fixture-picker:has([name="market-dataset"])),
  .site-main > .official-market > :is(h2, .official-controls),
  .market-filter-summary .cf-summary,
  :is(.opportunity-filters, .catalog-filters:has(.resource-toolbar)),
  :is(.opportunity-filters, .catalog-filters:has(.resource-toolbar)) + .catalog-count,
  .site details[open] > :not(summary) {
    animation: result-enter 190ms ease-out;
  }`)
    expect(css).toContain('animation: result-enter 200ms ease-out;')
    expect(css).toContain('@keyframes result-enter {\n  from { opacity: .55; translate: 0 5px; }\n}')
    expect(css).not.toMatch(/placement-notice|course-arrival|trend-bar-enter/)
    expect(css).not.toMatch(/\.site-main\s*\{/)
  })

  it.each([
    ['features/pathways/ResourcesPage.tsx', 'resources?.length ? filters.toString() : null', '<div ref={results} className="catalog-list">'],
    ['features/opportunities/OpportunitiesPage.tsx', 'groups.length ? params.toString() : null', '<div ref={results} className="catalog-list">'],
    ['features/profile/CoursesPage.tsx', 'courses.length ? query : null', '<div ref={results} className="catalog-list">'],
    ['public/PublicCoursesPage.tsx', 'courses.length ? query : null', '<div ref={results} className="catalog-list">'],
    ['features/pathways/PathwaysPage.tsx', 'useResultMotion<HTMLOListElement>(targets)', '<ol ref={results} className="reason-list">'],
    ['public/PublicResourcesPage.tsx', 'useResultMotion<HTMLOListElement>(targets)', '<ol ref={results} className="reason-list">'],
    ['public/DemoCourses.tsx', 'useResultMotion<HTMLParagraphElement>(params.toString())', '<p ref={resultCount} className="dc-count" role="status">'],
  ])('binds the existing result element without remounting it on %s', (file, revision, target) => {
    const code = source(file)
    expect(code).toContain(revision)
    expect(code).toContain(target)
  })
})
