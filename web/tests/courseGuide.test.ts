import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { CourseGuide } from '../src/features/planner/CourseGuide'

vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: (key: string) => key }) }))
vi.mock('../src/data/DataVersionContext', () => ({ useDataVersion: () => ({ config: { mode: 'demo' } }) }))

function render(url: string, completed?: string[]) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [url] }, createElement(CourseGuide, { completed })))
}
const button = (html: string, code: string) => html.match(new RegExp(`<button[^>]*data-role[^>]*><strong>${code}</strong>.*?</button>`))?.[0]

describe('course map page', () => {
  it('names each relation in words and marks completed courses', () => {
    const html = render('/course-map?program=stats-ml-ds&course=STAB57H3', ['STAB52'])
    expect(button(html, 'STAB57')).toContain('aria-pressed="true"')
    expect(button(html, 'STAB52')).toContain('Prerequisite · ✓ Completed')
    expect(button(html, 'STAC67')).toContain('Later course')
    expect(button(html, 'MATB61')).not.toContain('<small>')
    expect(html).toContain('/planner?course=STAB57H3')
  })

  it('opens a course outside the program and ignores unknown links', () => {
    expect(render('/course-map?program=stats-ml-ds&course=PSYA01H3')).toContain('Not on this map')
    const html = render('/course-map?program=nope&course=XYZ')
    expect(button(html, 'STAB52')).toContain('Selected')
  })

  it('shows elective options when a link points at one', () => {
    expect(button(render('/course-map?program=cs-software'), 'CSCD27')).toBeUndefined()
    expect(button(render('/course-map?program=cs-software&course=CSCD27H3'), 'CSCD27')).toContain('Elective option')
  })
})
