import { PocketNav, PocketNotice, useCompact } from './Pocket'
import { MyMenu } from '../pages/MySpace'
import { type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { UPSTREAM_DATA_REPO_URL } from '../data/sources'
import { labelFor, RUN_STATUS_LABELS } from '../data/labels'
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
  { to: '/market', key: 'nav.market' },
  { to: '/trends', key: 'nav.trends' },
  { to: '/compare', key: 'nav.compare' },
  { to: '/resources', key: 'nav.resources' },
  { to: '/opportunities', key: 'nav.opportunities' },
  { to: '/me', key: 'nav.me' },
]

export function PublicLayout({ children }: { children: ReactNode }) {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  const { config } = useDataVersion()
  const integration = config.mode === 'integration'
  return (
    <div className="site public-site">
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        const main = document.getElementById('main-content')
        main?.focus()
        main?.scrollIntoView({ block: 'start' })
      }}>
        {t('app.skipToContent')}
      </a>
      {compact && <PocketNav publicOnly />}
      <header className="site-header">
        {!compact && <>
        <div className="site-header-row">
          <Link to="/" className="site-title">
            {t('app.title')}
          </Link>
        </div>
        <nav aria-label={t('app.primaryNav')} className="site-nav">
          <ul>
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                {item.to === '/me' ? <MyMenu publicOnly /> : <NavLink to={item.to} end={item.end}>
                  {t(item.key)}
                </NavLink>}
              </li>
            ))}
          </ul>
        </nav></>}
        {compact && config.mode === 'demo' ? <PocketNotice /> : <>
        <p className="synthetic-banner" role="note">
          {integration ? (
            <>
              {t('app.integrationBanner')}
              {config.synthetic ? ' · SYNTHETIC' : null}
              {config.datasetVersion ? <> · <code>{config.datasetVersion}</code></> : null}
              {config.runStatus ? <> · {labelFor(RUN_STATUS_LABELS, config.runStatus, lang)}</> : null}
            </>
          ) : t(config.mode === 'published' ? 'market.dataset.published.note' : 'app.syntheticBanner')}
        </p>
        </>}
      </header>
      <main id="main-content" className="site-main" tabIndex={-1}>
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>
      <footer className="site-footer">
        <p>{t('footer.preview')}</p>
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
          {!integration ? <>{' · '}
            <a href="/contracts/PROVENANCE.md" target="_blank" rel="noreferrer">
              {t('footer.provenance')}
            </a>
          </> : null}
        </p>
      </footer>
    </div>
  )
}
