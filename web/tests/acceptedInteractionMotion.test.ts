import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { GuideStack } from '../src/components/GuideStack'
import { SaveStar } from '../src/components/SaveStar'

vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ lang: 'en', t: (key: string) => key }),
}))
vi.mock('../src/data/DataVersionContext', () => ({
  useDataVersion: () => ({ config: { mode: 'demo' } }),
}))

const source = (file: string) => readFileSync(new URL('../src/components/' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

// Accepted demo archive SHA-256: 7a0d59c0716694e03941a38553e68f6241872d663752119aefe2a2566b4f55a0
describe('accepted interaction motion', () => {
  it('keeps the guide transform transition gated by reduced-motion preference', () => {
    expect(source('guideStack.css')).toContain('@media (prefers-reduced-motion: no-preference) {\n  .guide-deck article { transition: transform 190ms cubic-bezier(.2,.8,.2,1); }\n}')
    expect(source('GuideStack.tsx')).not.toMatch(/\.animate\(/)
    expect(source('guideStack.css')).not.toMatch(/transition:\s*visibility/)
  })

  it('keeps guide routes, controls, and inaccessible inactive cards', () => {
    for (const examples of [true, false]) {
      const html = renderToStaticMarkup(createElement(MemoryRouter, {}, createElement(GuideStack, { examples })))
      expect(html).toContain(examples ? 'href="/planner?example=compare"' : 'href="/planner"')
      expect(html).toContain('href="/course-map"')
      expect(html).not.toContain('href="/courses"')
      expect(html).toContain('href="/opportunities"')
      expect(html).toContain('aria-label="Previous card"')
      expect(html).toContain('aria-label="Next card"')
      expect(html.match(/inert=""/g)).toHaveLength(2)
      expect(html.match(/aria-hidden="true"/g)?.length).toBeGreaterThanOrEqual(2)
      expect(html).toContain('role="status"')
    }
  })

  it('preserves the original star press, save confirmation and reduced-motion guard', () => {
    const css = source('feedback.css')
    const tsx = source('SaveStar.tsx')
    expect(css).toContain('@media (prefers-reduced-motion: no-preference) {\n  button:active:not([disabled]) .save-star[data-saved=false] { transform: scale(.94); }\n}')
    expect(tsx).toContain("!changed || !saved || !initiated || !star.current?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches")
    expect(tsx).toContain("{ transform: 'scale(.94)' },\n      { transform: 'scale(1.08)', offset: .55 },\n      { transform: 'none' },\n    ], { duration: 180, easing: 'ease-out' })")
    expect(tsx).toContain('return () => animation.cancel()')
    expect(renderToStaticMarkup(createElement(SaveStar, { saved: true }))).toContain('data-saved="true"')
    expect(renderToStaticMarkup(createElement(SaveStar, { saved: false }))).toContain('data-saved="false"')
  })
})
