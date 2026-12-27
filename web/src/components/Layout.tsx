import { PagePosition } from './PagePosition'
import { PocketNav, PocketNotice, useCompact } from './Pocket'
import { SUPABASE_CONFIGURED } from '../lib/supabase'
import { MyMenu } from '../pages/MySpace'
import { CourseSuiteNavLink } from '../features/planner/CourseTabs'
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
  { to: '/sample', key: 'nav.sample' },
  { to: '/market', key: 'nav.market' },
  { to: '/compare', key: 'nav.compare' },
  { to: '/resources', key: 'nav.resources' },
  { to: '/opportunities', key: 'nav.opportunities' },
  { to: '/courses', key: 'nav.courses' },
  { to: '/me', key: 'nav.me' },
]

export function Layout({ children }: { children: ReactNode }) {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  const { config } = useDataVersion()
  return (
    <div className="site">
      <PagePosition />
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        const main = document.getElementById('main-content')
        main?.focus()
        main?.scrollIntoView({ block: 'start' })
      }}>
        {t('app.skipToContent')}
      </a>
      {compact && <PocketNav myMenu={<MyMenu compact />} />}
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
                {item.to === '/me' ? <MyMenu /> : item.to === '/courses' ? <CourseSuiteNavLink shortcut /> : <NavLink to={item.to} end={item.end}>
                  {t(item.key)}
                </NavLink>}
              </li>
            ))}
          </ul>
        </nav></>}
        {config.mode === 'demo' && SUPABASE_CONFIGURED ? <p className="course-preview-note" role="note">
          {{
            zh: '公开内容为演示样例。登录后，点击保存会写入已连接的账号数据库。',
            en: 'Public content is for demonstration. Saving a signed-in plan writes to the connected account database.',
            fr: 'Contenu public de démonstration. Après connexion, la sauvegarde écrit dans la base du compte.',
          }[lang]}
        </p> : compact && config.mode === 'demo' ? <PocketNotice /> : <>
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
