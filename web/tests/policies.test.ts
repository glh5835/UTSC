import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PolicyLinks, PolicyPage, SignUpConsent } from '../src/features/policies/PolicyPage'
import { CONTACT_EMAIL, POLICIES, POLICY_IDS } from '../src/features/policies/policyText'
import { LanguageProvider } from '../src/i18n/LanguageContext'

const render = (node: ReturnType<typeof h>) => renderToStaticMarkup(h(LanguageProvider, null, h(MemoryRouter, null, node)))
const shape = (lang: 'zh' | 'en' | 'fr') => POLICY_IDS.map(id => POLICIES[lang][id].sections.map(section =>
  section.body.map(block => Array.isArray(block) ? block.length : block.includes('{email}') ? 'email' : 'text')))

describe('site policies', () => {
  it('covers the same points in every language', () => {
    expect(shape('zh')).toEqual(shape('en'))
    expect(shape('fr')).toEqual(shape('en'))
  })
  it('renders each page with a working contact address', () => {
    for (const id of POLICY_IDS) {
      const html = render(h(PolicyPage, { id }))
      expect(html).toContain('<h1>')
      expect(html).toContain(`href="mailto:${CONTACT_EMAIL}"`)
      expect(html).not.toContain('{email}')
    }
  })
  it('links every policy from the footer and the sign-up form', () => {
    const footer = render(h(PolicyLinks))
    for (const id of POLICY_IDS) expect(footer).toContain(`href="/${id}"`)
    const consent = render(h(SignUpConsent))
    expect(consent).toContain('href="/terms"')
    expect(consent).toContain('href="/privacy"')
  })
  it('is reachable in both the account and the public site', () => {
    for (const app of ['App', 'PublicApp']) {
      const source = readFileSync(new URL(`../src/${app}.tsx`, import.meta.url), 'utf8')
      for (const id of POLICY_IDS) expect(source).toContain(`path="/${id}"`)
    }
    for (const layout of ['Layout', 'PublicLayout']) {
      expect(readFileSync(new URL(`../src/components/${layout}.tsx`, import.meta.url), 'utf8')).toContain('<PolicyLinks />')
    }
  })
})
