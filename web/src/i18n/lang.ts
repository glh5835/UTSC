export type Lang = 'en' | 'zh' | 'fr'

export const LANG_STORAGE_KEY = 'utsc-web.lang'

export function isLang(value: unknown): value is Lang {
  return value === 'en' || value === 'zh' || value === 'fr'
}

/** Boot order: URL ?lang= wins (shareable links), then saved choice, then
 * English default. */
export function initialLang(search: string, storage: Storage | null): Lang {
  const param = new URLSearchParams(search).get('lang')
  if (isLang(param)) return param
  try {
    const stored = storage?.getItem(LANG_STORAGE_KEY)
    if (isLang(stored)) return stored
  } catch {
    // Storage unavailable (privacy mode etc.) — fall through to default.
  }
  return 'en'
}

export function htmlLangFor(lang: Lang): string {
  return lang === 'zh' ? 'zh-CN' : lang
}

type LanguageHistory = {
  location: Pick<Location, 'href'>
  history: Pick<History, 'state' | 'replaceState'>
}

/** Keep the current URL in sync without creating an entry or losing the
 * router's state (including Surface's temporary modal marker). */
export function syncHistoryLang(browser: LanguageHistory, lang: Lang) {
  try {
    const url = new URL(browser.location.href)
    if (url.searchParams.get('lang') === lang && url.searchParams.getAll('lang').length === 1) return
    url.searchParams.set('lang', lang)
    browser.history.replaceState(browser.history.state, '', url)
  } catch {
    // URL sync is a convenience; language still persists in storage/state.
  }
}

/** Back/Forward inside this document must not undo the global language
 * selection. A fresh document still uses initialLang's explicit URL priority. */
export function watchHistoryLang(browser: LanguageHistory & EventTarget, selected: () => Lang) {
  const sync = () => syncHistoryLang(browser, selected())
  browser.addEventListener('popstate', sync)
  return () => browser.removeEventListener('popstate', sync)
}
