import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { initialTheme, readTheme, THEME_KEY, themes, watchTheme, type Theme } from './theme'
import './appearance.css'

const darkQuery = '(prefers-color-scheme: dark)'
const ThemeContext = createContext<{
  preference: Theme
  select: (choice: Theme) => void
} | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<Theme>(initialTheme)
  useLayoutEffect(() => watchTheme(preference, window.matchMedia(darkQuery), palette => {
    document.documentElement.dataset.theme = palette
  }), [preference])
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === THEME_KEY) setPreference(readTheme(event.newValue))
      if (event.key === null) setPreference(initialTheme())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function select(choice: Theme) {
    setPreference(choice)
    try { localStorage.setItem(THEME_KEY, choice) } catch { /* This tab still remembers the choice. */ }
  }

  return <ThemeContext.Provider value={{ preference, select }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('useTheme must be used inside ThemeProvider')
  return value
}

export function ThemeOptions() {
  const { t } = useLanguage()
  const { preference, select } = useTheme()
  const name = useId()
  const reveal = useRef<HTMLSpanElement>(null)
  function choose(theme: Theme, origin: HTMLInputElement) {
    const layer = reveal.current
    const next = theme === 'system' ? (matchMedia(darkQuery).matches ? 'night' : 'day') : theme
    const previous = document.documentElement.dataset.theme
    select(theme)
    if (!layer?.animate || !window.CSS?.registerProperty) return
    for (const animation of layer.getAnimations()) animation.cancel()
    if (previous === next || matchMedia('(prefers-reduced-motion: reduce)').matches) return

    // Keep the live dialog interactive, including Back, during the whole reveal.
    const bounds = origin.getBoundingClientRect()
    const x = bounds.left + bounds.width / 2
    const y = bounds.top + bounds.height / 2
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    layer.style.setProperty('--origin', x + 'px ' + y + 'px')
    layer.style.setProperty('--old-surface', getComputedStyle(document.body).backgroundColor)
    layer.animate([
      { '--reveal-radius': '0px', opacity: .82 },
      { '--reveal-radius': radius + 24 + 'px', opacity: 0 },
    ], { duration: 460, easing: 'cubic-bezier(.22,.7,.28,1)' })
  }
  return <fieldset className="preference-options">
    <legend>{t('my.appearance')}</legend>
    {themes.map(theme => <label key={theme}>
      <span className={'theme-preview preview-' + theme} aria-hidden="true" />
      <span>{t(`my.theme.${theme}`)}</span>
      <input type="radio" name={name} value={theme} checked={preference === theme}
        onChange={event => choose(theme, event.currentTarget)} />
    </label>)}
    <span ref={reveal} className="theme-reveal" aria-hidden="true" />
  </fieldset>
}
