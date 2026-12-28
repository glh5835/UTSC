import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { UtscBundle } from '../src/data/types'
import { overview } from '../src/features/overview/model'
import { clearDemoPreview, demoPreviewPreferences, previewLanguage, stageDemoPreview } from '../src/features/email/previewPreferences'
import { weeklyDocument, weeklyIssue } from '../src/features/email/weeklyIssue'
import { renderWeeklyHtml, renderWeeklyText } from '../src/features/email/weeklyTemplate'
import { weeklyStrings } from '../src/features/email/weeklyStrings'

const pageUrl = 'http://127.0.0.1:5204/?unexpected=carryover#/weekly'

function fixture(): UtscBundle {
  return JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8'))
}

describe('weekly issue', () => {
  it('reuses the Overview week and filters by posting date rather than discovery time', () => {
    const bundle = fixture()
    const job = bundle.market_jobs.find(job => job.posted_date === '2026-10-26')!
    bundle.market_jobs.push({ ...job, job_key: 'discovered_this_week', posted_date: '2026-10-21', first_seen_at: '2026-10-26T12:00:00Z' })
    bundle.market_jobs.push({ ...job, job_key: 'unreviewed_this_week', role_classification_status: 'needs_review' })

    const issue = weeklyIssue(bundle, true)
    expect(issue).toMatchObject(overview(bundle, true)!.week)
    expect(issue).toMatchObject({ from: '2026-10-26', to: '2026-10-27', posted: 1, internships: 1 })
    expect(issue?.marketPath).toBe('/market?from=2026-10-26&to=2026-10-27')
  })

  it('uses the Toronto calendar boundary for published data and the last full week for lagging data', () => {
    const bundle = fixture()
    expect(weeklyIssue(bundle, false, new Date('2026-10-26T03:59:59Z'))).toMatchObject({ from: '2026-10-19', to: '2026-10-25' })
    expect(weeklyIssue(bundle, false, new Date('2026-10-26T04:00:00Z'))).toMatchObject({ from: '2026-10-26', to: '2026-10-26' })
    bundle.manifest.posting_to = '2026-10-19'
    const lagging = weeklyIssue(bundle, true)!
    expect(lagging).toMatchObject({ from: '2026-10-12', to: '2026-10-18', lagging: true, covered: true })
    expect(weeklyDocument(lagging, 'en', pageUrl, false).context).toContain(weeklyStrings.en.lastWeek)
  })

  it('retains postings in an old snapshot when its last full week precedes the default market window', () => {
    const bundle = fixture()
    bundle.manifest.posting_to = '2026-10-27'
    bundle.market_jobs = [{ ...bundle.market_jobs[0], posted_date: '2026-10-20' }]
    const old = weeklyIssue(bundle, false, new Date('2027-03-01T18:00:00Z'))
    expect(old).toMatchObject({ from: '2026-10-19', to: '2026-10-25', posted: 1, covered: true })
    const home = overview(bundle, false, new Date('2027-03-01T18:00:00Z'))!
    expect(home.stats.f).toBe(0)
    expect(home.week).toMatchObject({ from: '2026-10-19', to: '2026-10-25', posted: 1, covered: true })
    expect(old).toMatchObject(home.week)
  })

  it('distinguishes unavailable observations, observed zero, and a failed snapshot', () => {
    const bundle = fixture()
    bundle.market_jobs = []
    const empty = weeklyDocument(weeklyIssue(bundle, true)!, 'en', pageUrl, false)
    expect(empty.metrics.map(metric => metric.value)).toEqual(['0', '0'])
    expect(empty.context).toContain(weeklyStrings.en.empty)

    bundle.manifest.posting_from = null
    const missing = weeklyDocument(weeklyIssue(bundle, true)!, 'en', pageUrl, false)
    expect(missing.metrics).toEqual([])
    expect(missing.context).toContain(weeklyStrings.en.missing)

    bundle.manifest.run_status = 'failed'
    expect(weeklyIssue(bundle, true)).toBeNull()
  })

  it('shows counts as observations under partial coverage without adding a growth inference', () => {
    const bundle = fixture()
    bundle.manifest.run_status = 'partial'
    const partial = weeklyDocument(weeklyIssue(bundle, true)!, 'en', pageUrl, false)
    expect(partial.metrics.map(metric => metric.value)).toEqual(['1', '1'])
    expect(partial.context).toContain(weeklyStrings.en.partial)
    expect(renderWeeklyText(partial)).not.toMatch(/growth|increase|%/i)
  })
})

describe('local weekly email formats', () => {
  it('uses the fixed preference and hands off a demo choice only for its staged navigation', () => {
    const state = { weeklyPreview: 'from-email-preferences' }
    expect(demoPreviewPreferences(state)).toBeUndefined()
    stageDemoPreview('from-email-preferences', { enabled: false, language: 'fr' })
    const saved = demoPreviewPreferences(state)
    expect(saved?.enabled).toBe(false)
    expect(previewLanguage('zh', saved)).toBe('fr')
    expect(previewLanguage('zh', { enabled: true, language: 'site' })).toBe('zh')
    expect(previewLanguage('zh', null)).toBe('zh')
    expect(demoPreviewPreferences({ weeklyPreview: 'another-navigation' })).toBeUndefined()
    clearDemoPreview(state)
    expect(demoPreviewPreferences(state)).toBeUndefined()
  })

  it.each(['en', 'zh', 'fr'] as const)('renders the same issue and links in both %s formats', lang => {
    const issue = weeklyIssue(fixture(), true)!
    const message = weeklyDocument(issue, lang, pageUrl, true)
    const html = renderWeeklyHtml(message)
    const plain = renderWeeklyText(message)
    expect(html).toContain(`<html lang="${lang === 'zh' ? 'zh-CN' : lang}">`)
    for (const content of [html, plain]) {
      expect(content).toContain(message.period)
      expect(content).not.toContain(issue.dataset_version)
      expect(content).toContain(message.metadata[0].value)
      expect(content).toContain(weeklyStrings[lang].preview)
      expect(content).toContain(weeklyStrings[lang].optedOut)
      expect(content).toContain(weeklyStrings[lang].synthetic)
      expect(content).toContain(`?lang=${lang}#/me/email`)
      expect(content).not.toContain('unexpected=')
    }
    expect(plain).toContain(`?lang=${lang}#/market?from=2026-10-26&to=2026-10-27`)
    expect(html).toContain(`?lang=${lang}#/market?from=2026-10-26&amp;to=2026-10-27`)
  })

  it('escapes source content in HTML and uses only the app address for links', () => {
    const bundle = fixture()
    bundle.manifest.dataset_version = '<script>alert(1)</script>'
    bundle.market_jobs.forEach(job => { job.source = '<img src=x onerror=alert(1)>' })
    const issue = weeklyIssue(bundle, false, new Date('2026-10-27T18:00:00Z'))!
    const message = weeklyDocument(issue, 'en', pageUrl, false)
    const html = renderWeeklyHtml(message)
    expect(html).not.toContain('alert(1)&lt;/script&gt;')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).not.toMatch(/<script|<img/)
    expect(message.links.every(link => new URL(link.href).origin === 'http://127.0.0.1:5204')).toBe(true)
    expect(() => weeklyDocument(issue, 'en', 'javascript:alert(1)', false)).toThrow('HTTP(S)')
  })
})
