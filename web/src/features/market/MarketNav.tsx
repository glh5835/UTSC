import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { isComparisonView, marketParams, marketViews, type MarketView } from './marketViews'

const sections = {
  compare: { key: 'desktop.directionCompare', en: 'Compare', fr: 'Comparer',
    icon: 'M3 7h18v14H3zM8 7V4h8v3M3 12q9 4 18 0M12 13v3' },
  technical: { key: 'overview.tech', en: 'Tech skills', fr: 'Techniques',
    icon: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16' },
  soft: { key: 'overview.soft', en: 'Soft skills', fr: 'Humaines',
    icon: 'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5' },
  official: { key: 'nav.trends', en: 'Official trends', fr: 'Tendances officielles',
    icon: 'M2 9 12 3 22 9H2ZM5 11v7m5-7v7m4-7v7m5-7v7M2 21h20' },
} as const

export function MarketNav({ view, params, onAgain }: {
  view: MarketView
  params: URLSearchParams
  /** The open section was pressed again. */
  onAgain?: () => void
}) {
  const { t, lang } = useLanguage()
  return <nav className="market-sections" aria-label={t('nav.market')}>
    {marketViews.map(id => {
      const section = sections[id]
      const title = id === 'official' ? ({ zh: '官方就业趋势', en: 'Official employment trends', fr: 'Tendances officielles de l’emploi' }[lang]) : t(section.key)
      return <Link key={id} to={{ search: marketParams(params, id).toString() }}
        aria-current={(id === view || (id === 'compare' && isComparisonView(view))) ? 'page' : undefined} aria-label={title} replace={id === view}
        onClick={id === view ? onAgain : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={section.icon} /></svg>
        <span className="market-label">{title}</span>
        <span className="market-short">{lang === 'zh' ? title : section[lang]}</span>
      </Link>
    })}
  </nav>
}
