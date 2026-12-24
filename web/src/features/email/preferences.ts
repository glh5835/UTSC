import { isLang, type Lang } from '../../i18n/lang'

export type Preferences = { enabled: boolean; language: Lang | 'site' }
export type Change = Pick<Preferences, 'enabled'> | Pick<Preferences, 'language'>
export const defaults: Preferences = { enabled: false, language: 'site' }

// Separate keys prevent a language change in a stale tab from undoing an opt-out.
export const preferencePrefix = (userId: string) => `utsc-web.weekly.${userId}.`
export const changedField = (change: Change) => 'enabled' in change ? 'enabled' : 'language'

export function readPreferences(userId: string): Preferences | null {
  const prefix = preferencePrefix(userId)
  try {
    const enabled = localStorage.getItem(prefix + 'enabled')
    const language = localStorage.getItem(prefix + 'language')
    if (enabled !== null && enabled !== 'true' && enabled !== 'false') return null
    return {
      enabled: enabled === null ? defaults.enabled : enabled === 'true',
      language: isLang(language) ? language : defaults.language,
    }
  } catch {
    return null
  }
}

export function savePreference(userId: string, change: Change): boolean {
  const prefix = preferencePrefix(userId)
  try {
    if ('enabled' in change) localStorage.setItem(prefix + 'enabled', String(change.enabled))
    else localStorage.setItem(prefix + 'language', change.language)
    return true
  } catch {
    return false
  }
}

export function clearPreferences(userId: string) {
  const prefix = preferencePrefix(userId)
  try {
    localStorage.removeItem(prefix + 'enabled')
    localStorage.removeItem(prefix + 'language')
  } catch {
    // A browser storage restriction must not interrupt account deletion.
  }
}
