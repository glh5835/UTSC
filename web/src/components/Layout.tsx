import { PagePosition } from './PagePosition'
import { PocketNav, PocketNotice, useCompact } from './Pocket'
import { SUPABASE_CONFIGURED } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { MyMenu } from '../pages/MySpace'
import { DesktopNavigation } from './DesktopNavigation'
import { FavoriteFeedback } from '../features/favorites/FavoritesContext'
import { type ReactNode } from 'react'
import { useLanguage } from '../i18n/LanguageContext'
import { UPSTREAM_DATA_REPO_URL } from '../data/sources'
import { useDataVersion } from '../data/DataVersionContext'
import { ErrorBoundary } from './ErrorBoundary'
import { PolicyLinks } from '../features/policies/PolicyPage'

export function Layout({ children }: { children: ReactNode }) {
  const { t, lang } = useLanguage()
  const compact = useCompact()
  const { phase } = useAuth()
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
        {!compact && <DesktopNavigation signedIn={phase.kind === 'signedIn'} />}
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
        <p>{t('footer.about')}</p>
        <PolicyLinks />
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
