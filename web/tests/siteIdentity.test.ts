import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import en from '../src/i18n/en'
import fr from '../src/i18n/fr'
import zh from '../src/i18n/zh'

const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')

describe('site name', () => {
  it('is the same full name in every language, with an unofficial-site notice', () => {
    for (const messages of [en, zh, fr]) {
      expect(messages['app.title']).toBe('Career Prereq')
      expect(messages['app.tagline']).toBeTruthy()
      expect(messages['footer.about']).toContain('Career Prereq')
    }
    expect(read('index.html')).toContain('<title>Career Prereq</title>')
    for (const layout of ['Layout', 'PublicLayout']) expect(read(`src/components/${layout}.tsx`)).toContain("t('footer.about')")
  })

  it('leaves no former name in the website source', () => {
    const files = readdirSync(new URL('src/', root), { recursive: true, encoding: 'utf8' }).filter(file => /\.(tsx?|css)$/.test(file))
    for (const file of [...files.map(file => 'src/' + file.replaceAll('\\', '/')), 'index.html'])
      expect(read(file), file).not.toMatch(/UTSC (?:Career )?Navigator|Practice Navigator|职业与实践导航/)
  })
})
