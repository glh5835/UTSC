import { describe, expect, it, vi } from 'vitest'
import { initialLang, LANG_STORAGE_KEY, syncHistoryLang, watchHistoryLang, type Lang } from '../src/i18n/lang'

function fixture() {
  const location = { href: 'http://127.0.0.1:5256/?lang=en&extra=keep#/market?from=2026-12-21&to=2026-12-27' }
  const state = { idx: 2, key: 'filtered-market', usr: { available: true }, surface: 42 }
  const history = {
    state,
    replaceState: vi.fn((_data: unknown, _unused: string, url: string | URL | null | undefined) => {
      location.href = String(url)
    }),
    pushState: vi.fn(),
  }
  const browser = Object.assign(new EventTarget(), { location, history })
  return { browser, location, state, history }
}

describe('same-document language history', () => {
  it('updates only the language and replaces the exact current history state, never pushes', () => {
    const { browser, location, state, history } = fixture()
    syncHistoryLang(browser, 'fr')
    const url = new URL(location.href)
    expect(url.searchParams.get('lang')).toBe('fr')
    expect(url.searchParams.get('extra')).toBe('keep')
    expect(url.hash).toBe('#/market?from=2026-12-21&to=2026-12-27')
    expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(state, '', url)
    expect(history.replaceState.mock.calls[0][0]).toBe(state)
    expect(history.pushState).not.toHaveBeenCalled()
    syncHistoryLang(browser, 'fr')
    expect(history.replaceState).toHaveBeenCalledTimes(1)
  })

  it('only normalizes after a POP and reads the latest in-memory language through Back and Forward', () => {
    const { browser, location, history } = fixture()
    let lang: Lang = 'en'
    const stop = watchHistoryLang(browser, () => lang)
    expect(history.replaceState).not.toHaveBeenCalled()
    lang = 'fr'
    location.href = 'http://127.0.0.1:5256/?lang=en#/'
    browser.dispatchEvent(new Event('popstate'))
    expect(location.href).toBe('http://127.0.0.1:5256/?lang=fr#/')
    location.href = 'http://127.0.0.1:5256/?lang=en#/market?from=2026-12-21'
    browser.dispatchEvent(new Event('popstate'))
    expect(location.href).toBe('http://127.0.0.1:5256/?lang=fr#/market?from=2026-12-21')
    lang = 'zh'
    location.href = 'http://127.0.0.1:5256/#/'
    browser.dispatchEvent(new Event('popstate'))
    expect(location.href).toBe('http://127.0.0.1:5256/?lang=zh#/')
    expect(history.pushState).not.toHaveBeenCalled()
    stop()
    history.replaceState.mockClear()
    browser.dispatchEvent(new Event('popstate'))
    expect(history.replaceState).not.toHaveBeenCalled()
  })

  it('keeps URL sync best-effort when browser policy denies replacement', () => {
    const { browser, history } = fixture()
    history.replaceState.mockImplementation(() => { throw new Error('blocked') })
    expect(() => syncHistoryLang(browser, 'fr')).not.toThrow()
    expect(history.pushState).not.toHaveBeenCalled()
  })

  it('keeps explicit URL priority on a fresh document, then the stored choice, then English', () => {
    const storage = { getItem: vi.fn((key: string) => key === LANG_STORAGE_KEY ? 'fr' : null) } as unknown as Storage
    expect(initialLang('?lang=zh', storage)).toBe('zh')
    expect(storage.getItem).not.toHaveBeenCalled()
    expect(initialLang('', storage)).toBe('fr')
    expect(initialLang('?lang=invalid', storage)).toBe('fr')
    expect(initialLang('', null)).toBe('en')
    expect(initialLang('?lang=invalid', null)).toBe('en')
  })
})
