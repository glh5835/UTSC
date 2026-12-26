import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/LanguageContext'
import { marketParams, marketViews, type MarketView } from './marketViews'

const sections = {
  roles: { key: 'overview.roles', en: 'Roles', fr: 'Métiers',
    icon: 'M3 7h18v14H3zM8 7V4h8v3M3 12q9 4 18 0M12 13v3' },
  technical: { key: 'overview.tech', en: 'Tech skills', fr: 'Techniques',
    icon: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16' },
  soft: { key: 'overview.soft', en: 'Soft skills', fr: 'Humaines',
    icon: 'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5' },
  pairs: { key: 'overview.pairs', en: 'Skill pairs', fr: 'Combinaisons',
    icon: 'M9 15l6-6m-8 2-2 2a4.3 4.3 0 0 0 6 6l2-2m-2-10 2-2a4.3 4.3 0 0 1 6 6l-2 2' },
  monthly: { key: 'trends.posted', en: 'By month', fr: 'Par mois',
    icon: 'M3 5h18v16H3zM8 3v4m8-4v4M3 10h18M8 15v2m4-4v4m4-2v2' },
} as const

export function MarketNav({ view, params }: { view: MarketView; params: URLSearchParams }) {
  const { t, lang } = useLanguage()
  return <nav className="market-sections" aria-label={t('nav.market')}>
    {marketViews.map(id => {
      const section = sections[id]
      const title = t(section.key)
      return <Link key={id} to={{ search: marketParams(params, id).toString() }}
        aria-current={id === view ? 'page' : undefined} aria-label={title} replace={id === view}>
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={section.icon} /></svg>
        <span className="market-label">{title}</span>
        <span className="market-short">{lang === 'zh' ? title : section[lang]}</span>
      </Link>
    })}
  </nav>
}
