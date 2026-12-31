import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { revealPlacedCourse } from '../src/features/planner/plannerPlacementMotion'

function target(top: number, bottom: number) {
  return {
    focus: vi.fn(),
    getBoundingClientRect: vi.fn(() => ({ top, bottom } as DOMRect)),
    scrollIntoView: vi.fn(),
  }
}

describe('accepted placement feedback', () => {
  it('focuses a visible placement without changing scroll position', () => {
    const course = target(200, 300), reduced = vi.fn(() => false)
    revealPlacedCourse(course, 844, reduced)
    expect(course.focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(course.scrollIntoView).not.toHaveBeenCalled()
    expect(reduced).not.toHaveBeenCalled()
  })

  it.each([false, true])('scrolls only when needed and respects reduced motion: %s', reduced => {
    const course = target(725, 815)
    revealPlacedCourse(course, 844, () => reduced)
    expect(course.focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(course.scrollIntoView).toHaveBeenCalledExactlyOnceWith({
      block: 'center', inline: 'nearest', behavior: reduced ? 'instant' : 'smooth',
    })
  })

  it('attaches the original in-place motions to the current catalog, metrics and comparison table', () => {
    const planner = readFileSync(new URL('../src/features/planner/PlannerPage.tsx', import.meta.url), 'utf8')
    const comparison = readFileSync(new URL('../src/features/planner/PlanComparison.tsx', import.meta.url), 'utf8')
    expect(planner).toContain('useResultMotion<HTMLDivElement>(JSON.stringify([query, subject, level, breadth, limit, catalogExpanded]))')
    expect(planner).toContain('id="planner-catalog-results" ref={catalogResults}')
    expect(planner).toContain('useResultMotion<HTMLDListElement>(state.terms)')
    expect(planner).toContain('<dl ref={metrics} className="planner-metrics">')
    expect(comparison).toContain('useResultMotion<HTMLTableSectionElement>(JSON.stringify([selected, different]))')
    expect(comparison).toContain('<tbody ref={results} className="pc-terms">')
  })

  it('keeps placement marker, status live region and existing business call', () => {
    const source = readFileSync(new URL('../src/features/planner/PlannerPage.tsx', import.meta.url), 'utf8')
    expect(source).toContain('if (!revealPlacement.current || pickedCourse || !lastEdit?.term) return')
    expect(source).toContain('const next = placeCourse(state, id, term.id, completedCourseIds)')
    expect(source).toContain('data-placed={lastEdit?.course === id && lastEdit.term?.id === term.id || undefined}')
    expect(source).toContain('<p className="planner-status" role="status">')
    expect(source).toContain("<span key={lastEdit.course + ':' + lastEdit.term?.id}>")
    expect(source).toContain('return () => cancelAnimationFrame(frame)')
    const css = readFileSync(new URL('../src/features/planner/plannerPlacementMotion.css', import.meta.url), 'utf8')
    expect(css).toContain('@media screen and (prefers-reduced-motion: no-preference)')
    expect(css).toContain('animation: placement-notice 3s ease-out')
    expect(css).toContain('animation: course-arrival 2200ms ease-out')
    expect(css).toContain('pointer-events: none;')
    expect(css).toContain('calc(86px + env(safe-area-inset-bottom))')
    expect(css).not.toContain('result-enter')
    expect(source).toContain("import './plannerPlacementMotion.css'")
  })
})
