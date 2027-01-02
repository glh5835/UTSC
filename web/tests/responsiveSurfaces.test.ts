import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { nightColor } from '../scripts/nightPalette'
import { Surface } from '../src/components/Surface'
import { Market } from '../src/features/overview/Market'
import { Jobs } from '../src/features/overview/Jobs'
import { overview } from '../src/features/overview/model'
import { DemoStars, FavoriteButton } from '../src/features/favorites/FavoritesContext'
import { ImportPlanOptions } from '../src/features/planner/ImportPlanOptions'
import { createPlannerState } from '../src/features/planner/model'

vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ lang: 'zh', t: (key: string) => key }),
}))
vi.mock('../src/data/DataVersionContext', () => ({
  useDataVersion: () => ({ config: { mode: 'demo' } }),
}))

describe('shared panels and navigation', () => {
  it('keeps an undated job visible without showing its collection date as the posting date', () => {
    const bundle = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8'))
    const data = overview(bundle, true)!
    const job = data.listings.find(item => item.posted_precision === 'unknown')!
    const saves = { ids: [], toggle: vi.fn(), failure: false }
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/?job=' + encodeURIComponent(job.job_key)] },
      createElement(Jobs, { data, demo: true, saves })))
    expect(html).toContain('overview.posted · 日期未知')
    expect(html).not.toContain('<time')
  })

  it('keeps role counts on the student home page without the five reporting notes', () => {
    const bundle = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8'))
    const data = overview(bundle, true)!
    const html = renderToStaticMarkup(createElement(MemoryRouter, {}, createElement(Market, { data })))
    expect(html).not.toMatch(/overview\.(period|updated|coverage|scope|ratio)/)
    // The demo includes one undated posting first observed within the default window.
    expect(html).toContain('overview.roles · 21')
    expect(html).toContain('5/6')
    expect(html).toContain('href="/market"')
  })

  // Accepted demo archive SHA-256: 7a0d59c0716694e03941a38553e68f6241872d663752119aefe2a2566b4f55a0
  it('preserves accepted surface motion, including the reduced-motion gate', () => {
    const css = readFileSync(new URL('../src/components/surface.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    expect(css).toContain(`@media (prefers-reduced-motion: no-preference) {
  dialog.surface[open] { animation: surface-in .18s cubic-bezier(.2,.8,.2,1); }
  dialog.surface[open]::backdrop { animation: shade-in .16s ease-out; }
  dialog.surface-detail[open] { animation: edge-in .23s cubic-bezier(.2,.8,.2,1); }
  @media (max-width: 820px) {
    dialog.surface-detail[open], dialog.surface-task[open] { animation: base-in .23s cubic-bezier(.2,.8,.2,1); }
  }
}
@keyframes shade-in { from { opacity: 0 } }
@keyframes surface-in { from { opacity: 0; transform: translateY(6px) } }
@keyframes edge-in { from { opacity: .4; transform: translateX(32px) } }
@keyframes base-in { from { opacity: .4; transform: translateY(32px) } }`)
  })

  it('labels the dialog and makes both close controls unavailable while submitting', () => {
    const html = renderToStaticMarkup(createElement(Surface, { kind: 'task', title: '导入',
      subtitle: '学生', dismissible: false, onDismiss: vi.fn(), onBack: vi.fn(),
      children: '预览', footer: '保存',
    }))
    const id = html.match(/aria-labelledby="([^"]+)"/)?.[1]
    expect(id).toBeTruthy()
    expect(html).toContain('id="' + id + '"')
    expect(html.match(/disabled=""/g)).toHaveLength(2)
    expect(html.indexOf('预览')).toBeLessThan(html.indexOf('surface-footer'))
  })

  it('previews six named plans and blocks import over capacity, excluding duplicates', () => {
    const submit = vi.fn()
    const items = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: '计划' + i,
      plan: createPlannerState(), duplicate: i === 0, excluded: 0 }))
    const html = renderToStaticMarkup(createElement(ImportPlanOptions, {
      email: 'student@example.invalid', items, count: 9, onImport: submit, busy: false,
      disabled: false, onDismiss: vi.fn(),
    }))
    expect(html).toContain('student@example.invalid')
    expect(html.match(/type="checkbox"/g)).toHaveLength(6)
    expect(html).toContain('已导入')
    expect(html).toContain('请减少 2 份')
    expect(html).toMatch(/disabled=""[^>]*>下一步/)
    expect(html).not.toContain('确认导入')
    expect(submit).not.toHaveBeenCalled()
  })

  it('only exposes the temporary star inside the demo provider', () => {
    const star = createElement(FavoriteButton, { id: 'test', type: 'resource' })
    expect(renderToStaticMarkup(star)).toContain('fav.preview')
    const html = renderToStaticMarkup(createElement(DemoStars, { children: star }))
    expect(html).toContain('临时收藏')
    expect(html).toContain('aria-pressed="false"')
  })
})

describe('night theme', () => {
  it('distinguishes text, borders, button fills and surfaces while retaining day fallbacks', () => {
    expect(nightColor('color', '#172033')).toBe('var(--night-ink, #172033)')
    expect(nightColor('background', '#fff')).toBe('var(--night-panel, #fff)')
    expect(nightColor('background', 'var(--accent)')).toBe('var(--night-action, var(--accent))')
    expect(nightColor('border', '1px solid #dadada')).toBe('1px solid var(--night-line, #dadada)')
    expect(nightColor('--planner-warn-bg', '#fff5dd')).toBe('var(--night-amber-bg, #fff5dd)')
  })

  it('leaves gradients, night tokens, print white text and existing variables intact', () => {
    expect(nightColor('background', 'linear-gradient(#fff,#ccc)')).toBe('linear-gradient(#fff,#ccc)')
    expect(nightColor('--night-panel', '#172033')).toBe('#172033')
    expect(nightColor('color', 'white')).toBe('white')
    expect(nightColor('color', 'var(--ink)')).toBe('var(--ink)')
  })
})
