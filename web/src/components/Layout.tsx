import { PocketNav, PocketNotice, useCompact } from './Pocket'
import { MyMenu } from '../pages/MySpace'
import { FavoriteFeedback } from '../features/favorites/FavoritesContext'
import { type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { UPSTREAM_DATA_REPO_URL } from '../data/sources'
import { useDataVersion } from '../data/DataVersionContext'
import type { TxKey } from '../i18n/en'
import { ErrorBoundary } from './ErrorBoundary'

interface NavItem {
  to: string
  key: TxKey
  end?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', key: 'nav.home', end: true },
  { to: '/jobs', key: 'nav.jobs' },
  { to: '/sample', key: 'nav.sample' },
  { to: '/market', key: 'nav.market' },
  { to: '/trends', key: 'nav.trends' },
  { to: '/compare', key: 'nav.compare' },
  { to: '/resources', key: 'nav.resources' },
  { to: '/opportunities', key: 'nav.opportunities' },
  { to: '/me', key: 'nav.me' },
]

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useLanguage()
  const compact = useCompact()
  const { config } = useDataVersion()
  return (
    <div className="site">
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        const main = document.getElementById('main-content')
        main?.focus()
        main?.scrollIntoView({ block: 'start' })
      }}>
        {t('app.skipToContent')}
      </a>
      {compact && <PocketNav />}
      <header className="site-header">
        {!compact && <>
        <div className="site-header-row">
          <Link to="/" className="site-title">
            {t('app.title')}
          </Link>
        </div>
        <nav aria-label={t('app.primaryNav')} className="site-nav">
          <ul>
            {NAV_ITEMS.filter(item => config.mode !== 'published' || item.to !== '/sample').map((item) => (
              <li key={item.to}>
                {item.to === '/me' ? <MyMenu /> : <NavLink to={item.to} end={item.end}>
                  {t(item.key)}
                </NavLink>}
              </li>
            ))}
          </ul>
        </nav></>}
        {compact && config.mode === 'demo' ? <PocketNotice /> : <>
        {config.mode !== 'published' ? <p className="synthetic-banner" role="note">
          {t(config.mode === 'integration' ? 'app.integrationBanner' : 'app.syntheticBanner')}
        </p> : null}
        </>}
      </header>
      <main id="main-content" className="site-main" tabIndex={-1}>
        <FavoriteFeedback /><ErrorBoundary>{children}</ErrorBoundary>
      </main>
      <footer className="site-footer">
        <p>{t(config.mode === 'published' ? 'footer.published' : 'footer.preview')}</p>
        {config.datasetVersion ? <p>{t('manifest.datasetVersion')} <code>{config.datasetVersion}</code></p> : null}
        <p>{t('footer.contract', { commit: config.contractCommit })}</p>
        <p>
          <a href={UPSTREAM_DATA_REPO_URL} target="_blank" rel="noreferrer">
            {t('footer.dataRepo')}
          </a>
          {' · '}
          <a
            href="https://github.com/glh5835/UTSC"
            target="_blank"
            rel="noreferrer"
          >
            {t('footer.websiteRepo')}
          </a>
          {' · '}
          <a href={config.deploymentPath ?? '/contracts/PROVENANCE.md'} target="_blank" rel="noreferrer">
            {t('footer.provenance')}
          </a>
        </p>
      </footer>
    </div>
  )
}
