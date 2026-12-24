import type { Lang } from './lang'

const locales = { en: 'en-CA', zh: 'zh-CN', fr: 'fr-CA' }

// Keep date-only values and publication windows on their original calendar day.
export function displayDate(value: string, lang: Lang, mode: 'date' | 'local' | 'utc' = 'date') {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'
  const withTime = mode !== 'date' && value.includes('T')
  return new Intl.DateTimeFormat(locales[lang], {
    dateStyle: 'medium',
    timeStyle: withTime ? 'short' : undefined,
    timeZone: mode === 'local' && withTime ? undefined : 'UTC',
  }).format(date)
}
