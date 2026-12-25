import { useLayoutEffect, useState, type MouseEvent } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { LanguageToggle } from './LanguageToggle'
import './appearance.css'

const preference = 'utsc.appearance'
const labels = {
  zh: ['切换至夜间主题', '切换至日间主题'],
  en: ['Use dark theme', 'Use light theme'],
  fr: ['Activer le thème sombre', 'Activer le thème clair'],
}

function nightPreference() {
  if (typeof document === 'undefined') return false
  const mode = document.documentElement.dataset.theme
  if (mode) return mode === 'night'
  try { return localStorage.getItem(preference) === 'night' }
  catch { return false }
}

export function ThemeSwitch() {
  const { lang } = useLanguage()
  const [night, setNight] = useState(nightPreference)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = night ? 'night' : 'day'
  }, [night])
  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const root = document.documentElement
    const next = night ? 'day' : 'night'
    const apply = () => {
      root.dataset.theme = next
      setNight(!night)
      try { localStorage.setItem(preference, next) } catch { /* Use this page only. */ }
    }
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply()
      return
    }
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = event.detail ? event.clientX : bounds.left + bounds.width / 2
    const y = event.detail ? event.clientY : bounds.top + bounds.height / 2
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    const transition = document.startViewTransition(apply)
    transition.ready.then(() => {
      root.animate({
        clipPath: [0, radius].map(size => 'circle(' + size + 'px at ' + x + 'px ' + y + 'px)'),
      }, { duration: 460, easing: 'cubic-bezier(.22,.7,.28,1)', pseudoElement: '::view-transition-new(root)' })
    }).catch(() => { /* A skipped transition still applies the chosen theme. */ })
  }
  const label = labels[lang][night ? 1 : 0]
  return <button type="button" onClick={toggle} aria-label={label} title={label} className="theme-switch">
    <svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {night ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>
        : <path d="M20.8 14.7A9.3 9.3 0 0 1 9.3 3.2a9.2 9.2 0 1 0 11.5 11.5Z"/>}
    </svg>
  </button>
}

export function Appearance() {
  return <div className="appearance"><LanguageToggle /><ThemeSwitch /></div>
}
