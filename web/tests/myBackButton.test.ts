import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = (file: string) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

describe('My back link feedback', () => {
  it('keeps the existing localized link and destination without changing desktop sidebar layout', () => {
    expect(source('pages/MySpace.tsx')).toContain('<Link className="my-space-back" to="/me">{t(\'my.back\')}</Link>')
    const css = source('styles.css')
    expect(css).toContain('min-height: 44px; max-width: 100%;')
    expect(css).toContain('border-radius: 999px; background: color-mix(in srgb, var(--accent) 8%, var(--panel));')
    expect(css).toContain('text-decoration: none; text-align: center; overflow-wrap: anywhere;')
    expect(css).toContain('.my-space-back { display: none; }')
  })

  it('supplies color and press feedback, a visible keyboard focus ring and reduced-motion fallback', () => {
    const css = source('styles.css')
    expect(css).toContain('.my-space-back:hover')
    expect(css).toContain('.my-space-back:active { background:')
    expect(css).toContain('.site .my-space-back:focus-visible {\n  outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 999px;')
    expect(css).toContain('@media screen and (prefers-reduced-motion: no-preference) {\n  .my-space-back {\n    transition: transform 150ms cubic-bezier(.2,.8,.2,1), background-color 150ms, border-color 150ms;')
    expect(css).toContain('.my-space-back:active { transform: scale(.98); }')
    expect(css).toContain('@media (prefers-reduced-motion: reduce) {\n  .my-space-back { transition: none; transform: none; }')
    expect(css).toContain(':root[data-theme=night] .site .my-space-back {\n    color: var(--night-blue); background: var(--night-blue-bg);')
    expect(css).toContain('background: color-mix(in srgb, var(--night-blue) 17%, var(--night-blue-bg));')
  })
})
