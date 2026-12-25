export const THEME_KEY = 'utsc.appearance'
export const themes = ['day', 'night', 'system'] as const
export type Theme = typeof themes[number]

export function readTheme(value: string | null): Theme {
  return value === 'day' || value === 'night' ? value : 'system'
}

export function initialTheme(): Theme {
  try { return readTheme(window.localStorage.getItem(THEME_KEY)) }
  catch { return 'system' }
}

// Keep the saved preference separate from the currently displayed palette.
export function watchTheme(
  preference: Theme,
  media: Pick<MediaQueryList, 'matches' | 'addEventListener' | 'removeEventListener'>,
  display: (value: 'day' | 'night') => void,
) {
  if (preference !== 'system') {
    display(preference)
    return
  }
  const update = () => display(media.matches ? 'night' : 'day')
  update()
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}
