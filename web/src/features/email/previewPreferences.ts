import type { Lang } from '../../i18n/lang'
import type { Preferences } from './preferences'

// Only the navigation ID goes into history. Demo choices last for one route
// transition and are never restored after refresh or back/forward navigation.
let pendingDemo: { id: string; value: Preferences } | undefined

export function stageDemoPreview(id: string, value: Preferences) {
  pendingDemo = { id, value }
}

export function demoPreviewPreferences(state: unknown): Preferences | undefined {
  if (!state || typeof state !== 'object' || !('weeklyPreview' in state)) return undefined
  return pendingDemo && state.weeklyPreview === pendingDemo.id ? pendingDemo.value : undefined
}

export function clearDemoPreview(state: unknown) {
  if (demoPreviewPreferences(state)) pendingDemo = undefined
}

export function previewLanguage(site: Lang, preferences?: Preferences | null): Lang {
  return preferences && preferences.language !== 'site' ? preferences.language : site
}
